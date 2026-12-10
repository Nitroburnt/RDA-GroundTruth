import { z } from 'zod';
import type { PoolClient } from 'pg';
import { locationContext } from '@/lib/location-search';
import { customSectorOption, fundingSectors } from '@/lib/funding-sectors';
import { currentProfile } from '@/lib/session';
import { transaction } from '@/lib/transaction';
import { sendProposal, decideProposal } from '@/services/funding';
import { reviewProgress, submitClaim } from '@/services/progress';
import { reportSnapshot } from '@/services/reporting';

const id = z.string().uuid();
const day = z.iso.date();
const amount = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Enter an INR amount with at most two decimal places').refine(value => Number(value) > 0);
const count = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(2147483647));
const label = z.string().min(2).max(150);
const notes = z.string().max(2000);
const partnerships = ['PARTNERSHIP_MANAGER','PARTNERSHIP_EXEC'];
const operations = ['OPERATIONS_MANAGER','TEAM_LEAD'];
const field = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

class FieldError extends Error {
  constructor(readonly fieldName:string,message:string) {
    super(message);
  }
}
function input<S extends z.ZodType>(form:FormData,name:string,schema:S) {
  const parsed=schema.safeParse(field(form,name));
  if(!parsed.success)throw new FieldError(name,parsed.error.issues[0]?.message||'Check this value.');
  return parsed.data;
}

class PermissionError extends Error {}

async function actor(roles: string[]) {
  const profile = await currentProfile();
  if (!roles.includes(profile.role)) throw new PermissionError('You do not have permission for this action.');
  return profile;
}

type Profile = Awaited<ReturnType<typeof currentProfile>>;
const offerParticipants=['DONOR',...partnerships];

async function lockOpenOffer(client:PoolClient, request:string, me:Profile) {
  const offer=await client.query(`SELECT r.id FROM funding_requests r JOIN donors d ON d.id=r.donor_id
    WHERE r.id=$1 AND r.status='OPEN' AND (
      ($2='DONOR' AND r.donor_id=$3) OR ($2='PARTNERSHIP_EXEC' AND d.account_owner_id=$4)
      OR $2 IN ('PARTNERSHIP_MANAGER','OPERATIONS_MANAGER')
    ) FOR UPDATE OF r FOR SHARE OF d`,[request,me.role,me.donor_id,me.user_id]);
  if (!offer.rowCount) throw new Error('The open offer is unavailable.');
}

async function change(profile: Profile, statement: string, values: unknown[], unavailable: string) {
  await transaction(async client => {
    const result = await client.query(statement, values);
    if (!result.rowCount) throw new Error(unavailable);
  }, profile.user_id);
}

async function createProposal(form: FormData) {
  const me = await actor(partnerships);
  await sendProposal(input(form,'request',id), input(form,'project',id), me.user_id);
}

async function decide(form: FormData) {
  const me = await actor(['DONOR']);
  await decideProposal(input(form,'proposal',id), me.user_id, z.enum(['ACCEPTED','DECLINED']).parse(field(form,'decision')));
}

async function saveDonor(form: FormData) {
  const me = await actor(['PARTNERSHIP_MANAGER']);
  const donor = field(form,'donor');
  const owner = input(form,'owner',z.string().min(1,'Select a Partnerships Executive.'));
  const name = input(form,'name',label);
  const contact = input(form,'contact',notes) || null;
  const email = field(form,'email') ? z.email().parse(field(form,'email')) : null;
  const guard = "EXISTS (SELECT 1 FROM profiles WHERE user_id=$4 AND role='PARTNERSHIP_EXEC' AND active)";
  await change(me, donor
    ? `UPDATE donors SET name=$1,contact_name=$2,contact_email=$3,account_owner_id=$4,updated_at=now() WHERE id=$5 AND ${guard}`
    : `INSERT INTO donors(name,contact_name,contact_email,account_owner_id) SELECT $1,$2,$3,$4 WHERE ${guard}`,
    [name,contact,email,owner,...(donor ? [id.parse(donor)] : [])], 'The donor or account owner is unavailable.');
}

async function createRequest(form: FormData) {
  const me = await actor([...partnerships,'DONOR']);
  const donor = me.role==='DONOR' ? me.donor_id : input(form,'donor',id);
  const selected=Number(field(form,'locationId'));
  const locationError='Select a preferred location from the suggestions.';
  if(!Number.isInteger(selected)||selected<=0||selected>2147483647)throw new FieldError('location',locationError);
  const budget=input(form,'budget',amount);
  // Offers already open in an older client can still submit their typed sector.
  const legacySector = !form.has('sector') && form.has('vertical');
  const sectorChoice = legacySector ? customSectorOption
    : input(form,'sector',z.enum([...fundingSectors,customSectorOption],{error:'Select a preferred sector.'}));
  const sector = sectorChoice===customSectorOption
    ? input(form,legacySector?'vertical':'customSector',z.string().min(2,'Enter a sector name with at least 2 characters.').max(150))
    : sectorChoice;
  const offerNotes=input(form,'notes',notes);
  await transaction(async client=>{
    const place=(await client.query('SELECT id,name,region,district,country,feature FROM geographic_places WHERE id=$1',[selected])).rows[0];
    if(!place||field(form,'location')!==place.name)throw new FieldError('location',locationError);
    const display=place.name+' · '+locationContext(place);
    const result=await client.query(`INSERT INTO funding_requests(
      donor_id,budget_inr,preferred_vertical,preferred_location,notes,created_by,preferred_place_id,preferred_place_label)
      SELECT d.id,$2,$3,$4,$5,$6,$8,$9 FROM donors d
      WHERE d.id=$1 AND ($7<>'PARTNERSHIP_EXEC' OR d.account_owner_id=$6)`,
      [donor,budget,sector,place.name,offerNotes,me.user_id,me.role,place.id,display]);
    if(!result.rowCount)throw new Error('The donor account is unavailable.');
  },me.user_id);
}

async function closeRequest(form: FormData) {
  const me=await actor(offerParticipants);
  const request=input(form,'request',id);
  await transaction(async client=>{
    await lockOpenOffer(client,request,me);
    const {rows:[costs]}=await client.query<{has_assessment:boolean;has_unallocated:boolean}>(`
      SELECT count(*)>0 AS has_assessment,
        count(*) FILTER (WHERE cost_allocated_at IS NULL)>0 AS has_unallocated
      FROM assessments WHERE request_id=$1`,[request]);
    if (costs.has_unallocated) {
      throw new Error('A needs assessment was requested for this offer. Operations must request its cost and the donor must allocate it before closing.');
    }
    if (costs.has_assessment && field(form,'confirmAssessmentCosts')!=='yes') {
      throw new Error('Confirm the assessment costs before closing this offer.');
    }
    await client.query("UPDATE funding_requests SET status='CLOSED',updated_at=now() WHERE id=$1",[request]);
    await client.query("UPDATE proposals SET status='WITHDRAWN',updated_at=now() WHERE request_id=$1 AND status='SENT'",[request]);
  },me.user_id);
}

async function requestAssessment(form: FormData) {
  const me=await actor(offerParticipants);
  const request=input(form,'request',id);
  const needs=input(form,'needs',notes);
  await transaction(async client=>{
    await lockOpenOffer(client,request,me);
    const result=await client.query(`INSERT INTO assessments(request_id,status,needs,requested_by)
      SELECT $1,'REQUESTED',$2,$3 WHERE $4<>'DONOR' OR NOT EXISTS (
        SELECT 1 FROM assessments WHERE request_id=$1
      )`,[request,needs,me.user_id,me.role]);
    if (!result.rowCount) throw new Error('This offer already has a needs assessment.');
  },me.user_id);
}

async function requestAssessmentCost(form:FormData) {
  const me=await actor(['OPERATIONS_MANAGER']);
  const request=input(form,'request',id);
  const assessment=input(form,'assessment',id);
  const cost=input(form,'cost',amount);
  const reason=input(form,'reason',z.string().min(1,'Describe the assessment expenses.').max(500));
  await transaction(async client=>{
    await lockOpenOffer(client,request,me);
    const result=await client.query(`UPDATE assessments SET cost_inr=$1,cost_reason=$2,cost_requested_by=$3,
      cost_requested_at=now(),updated_at=now()
      WHERE id=$4 AND request_id=$5 AND cost_allocated_at IS NULL`,[cost,reason,me.user_id,assessment,request]);
    if (!result.rowCount) throw new Error('The assessment is unavailable or its cost is already allocated.');
  },me.user_id);
}

async function allocateAssessmentCost(form:FormData) {
  const me=await actor(['DONOR']);
  const request=input(form,'request',id);
  const assessment=input(form,'assessment',id);
  const cost=input(form,'cost',amount);
  await transaction(async client=>{
    await lockOpenOffer(client,request,me);
    const result=await client.query(`UPDATE assessments SET cost_allocated_by=$1,cost_allocated_at=now(),updated_at=now()
      WHERE id=$2 AND request_id=$3 AND cost_inr=$4 AND cost_allocated_at IS NULL`,[me.user_id,assessment,request,cost]);
    if (!result.rowCount) throw new Error('The assessment cost changed or was already allocated. Refresh the offer to see its current status.');
  },me.user_id);
}

async function assignAssessment(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  await change(me, `UPDATE assessments SET lead_id=$1,status='IN_PROGRESS',updated_at=now()
    WHERE id=$2 AND lead_id IS NULL AND status IN ('REQUESTED','RETURNED','IN_PROGRESS')
    AND EXISTS(SELECT 1 FROM profiles WHERE user_id=$1 AND role='TEAM_LEAD' AND active)`,
    [field(form,'lead'),input(form,'assessment',id)], 'Select an active team lead for an assessment that still needs one.');
}

async function submitAssessment(form: FormData) {
  const me = await actor(['TEAM_LEAD']);
  const start = input(form,'start',day);
  const end = input(form,'end',day);
  if (end < start) throw new FieldError('end','The planned end must be on or after the start.');
  await change(me, `UPDATE assessments SET site=$1,district=$2,state=$3,vertical=$4,needs=$5,proposed_scope=$6,
    estimate_inr=$7,target_beneficiaries=$8,planned_start=$9,planned_end=$10,status='SUBMITTED',updated_at=now()
    WHERE id=$11 AND lead_id=$12 AND status IN ('IN_PROGRESS','RETURNED')`,
    [input(form,'site',label),field(form,'district'),field(form,'state'),input(form,'vertical',label),
     input(form,'needs',notes.min(3)),input(form,'scope',notes.min(5)),input(form,'cost',amount),
     input(form,'target',count),start,end,input(form,'assessment',id),me.user_id], 'The assessment is unavailable.');
}

async function approveAssessment(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  const assessment = input(form,'assessment',id);
  if (field(form,'decision')==='RETURNED') {
    await change(me, `UPDATE assessments SET status='RETURNED',review_note=$2,reviewed_by=$3,updated_at=now()
      WHERE id=$1 AND status='SUBMITTED'`,
      [assessment,input(form,'reason',notes.min(1,'Enter a reason for returning the assessment.')),me.user_id], 'The submitted assessment is unavailable.');
    return;
  }
  await change(me, `WITH approved AS (
    UPDATE assessments SET status='APPROVED',reviewed_by=$2,updated_at=now()
    WHERE id=$1 AND status='SUBMITTED' RETURNING *
  ) INSERT INTO projects(title,vertical,site,district,state,scope,target_beneficiaries,estimate_inr,assessment_id,start_on,due_on,status)
    SELECT 'Community project · '||a.site,a.vertical,a.site,a.district,a.state,a.proposed_scope,a.target_beneficiaries,
      a.estimate_inr,a.id,a.planned_start,a.planned_end,'READY'
    FROM approved a`, [assessment,me.user_id], 'The submitted assessment is unavailable.');
}

async function saveInventory(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  const project = field(form,'project');
  const values = [input(form,'title',label),input(form,'vertical',label),input(form,'site',label),
    field(form,'district'),field(form,'state'),input(form,'scope',notes.min(5)),input(form,'target',count),
    input(form,'estimate',amount),z.enum(['DRAFT','READY']).parse(field(form,'status'))];
  const update = `UPDATE projects SET title=$1,vertical=$2,site=$3,district=$4,state=$5,scope=$6,target_beneficiaries=$7,
    estimate_inr=$8,status=$9,updated_at=now() WHERE id=$10 AND donor_id IS NULL AND status IN ('DRAFT','READY')
    AND NOT EXISTS(SELECT 1 FROM proposals WHERE project_id=projects.id AND status='SENT')`;
  const insert = `INSERT INTO projects(title,vertical,site,district,state,scope,target_beneficiaries,estimate_inr,status)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`;
  await change(me,project?update:insert,[...values,...(project?[id.parse(project)]:[])],'The inventory project has a pending proposal or is unavailable.');
}

async function assignLead(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  await change(me, `UPDATE projects SET lead_id=$1,updated_at=now() WHERE id=$2 AND status='ACTIVE' AND lead_id IS NULL
    AND EXISTS(SELECT 1 FROM profiles WHERE user_id=$1 AND role='TEAM_LEAD' AND active)`,
    [field(form,'lead'),input(form,'project',id)], 'Select an active team lead for an active project that still needs one.');
}

async function saveMilestone(form: FormData) {
  const me = await actor(operations);
  const milestone = field(form,'milestone');
  const values = [input(form,'project',id),me.role,me.user_id,input(form,'title',label),
    input(form,'description',notes),z.coerce.number().positive().max(999999).parse(field(form,'weight')),input(form,'due',day)];
  const project = "SELECT id FROM projects WHERE id=$1 AND status='ACTIVE' AND ($2='OPERATIONS_MANAGER' OR lead_id=$3) FOR UPDATE";
  await change(me, milestone
    ? `WITH allowed AS (${project}) UPDATE milestones SET title=$4,description=$5,weight=$6,due_on=$7,updated_at=now()
       WHERE id=$8 AND project_id IN (SELECT id FROM allowed)`
    : `WITH allowed AS (${project}) INSERT INTO milestones(project_id,title,description,weight,due_on)
       SELECT id,$4,$5,$6,$7 FROM allowed`, [...values,...(milestone ? [id.parse(milestone)] : [])], 'The project or milestone is unavailable.');
}

async function createTask(form: FormData) {
  const me = await actor(operations);
  const task = field(form,'task');
  const allowed = `SELECT m.id FROM milestones m JOIN projects p ON p.id=m.project_id
    WHERE m.id=$1 AND p.status='ACTIVE' AND ($2='OPERATIONS_MANAGER' OR p.lead_id=$3)
    AND EXISTS(SELECT 1 FROM profiles WHERE user_id=$6 AND role='FIELD_WORKER' AND active
      AND ($2='OPERATIONS_MANAGER' OR supervisor_id=$3)) FOR UPDATE OF p`;
  const values = [input(form,'milestone',id),me.role,me.user_id,input(form,'title',label),
    input(form,'description',notes),field(form,'worker'), input(form,'due',day),input(form,'target',notes)];
  await change(me, task
    ? `WITH allowed AS (${allowed}) UPDATE tasks SET title=$4,description=$5,assignee_id=$6,due_on=$7,target_description=$8,updated_at=now()
       WHERE id=$9 AND assignee_id IS NULL AND milestone_id IN (SELECT id FROM allowed)`
    : `WITH allowed AS (${allowed}) INSERT INTO tasks(milestone_id,title,description,assignee_id,due_on,target_description)
       SELECT id,$4,$5,$6,$7,$8 FROM allowed`, [...values,...(task ? [id.parse(task)] : [])], 'The milestone, task, or worker is unavailable.');
}

async function completeProject(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  await change(me, `UPDATE projects p SET status='COMPLETED',updated_at=now() WHERE p.id=$1 AND p.status='ACTIVE'
    AND EXISTS (SELECT 1 FROM verified_milestones WHERE project_id=p.id)
    AND NOT EXISTS (SELECT 1 FROM verified_milestones WHERE project_id=p.id AND verified_pct<100)`,
    [input(form,'project',id)], 'Every milestone must be fully verified before completing the project.');
}

async function submitProgress(form: FormData) {
  const me = await actor(['FIELD_WORKER']);
  await submitClaim({
    actor:me.user_id, task:input(form,'task',id), key:input(form,'clientKey',id),
    pct:z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(100)).parse(field(form,'pct')),
    note:input(form,'note',notes.min(1)), blocker:input(form,'blocker',notes),
    files:form.getAll('files').filter((value):value is File => value instanceof File && (value.size>0 || value.name!==''))
  });
}

async function review(form: FormData) {
  const me = await actor(operations);
  await reviewProgress(input(form,'update',id), me.user_id, z.enum(['APPROVED','RETURNED']).parse(field(form,'decision')),
    input(form,'reason',notes),field(form,'visible')==='on');
}

async function createReport(form: FormData) {
  const me = await actor(partnerships);
  const kind = z.enum(['Monthly','Quarterly','Annual']).parse(field(form,'kind'));
  const start = input(form,'start',day);
  const end = input(form,'end',day);
  const due = day.parse(field(form,'due') || end);
  if(end<start)throw new FieldError('end','The period end must be on or after its start.');
  if(due<end)throw new FieldError('due','The due date must be on or after the period end.');
  await change(me, `INSERT INTO reports(project_id,period_label,period_start,period_end,due_on,status,created_by)
    SELECT p.id,$2,$3,$4,$5,$6,$7 FROM projects p JOIN donors d ON d.id=p.donor_id
    WHERE p.id=$1 AND p.status IN ('ACTIVE','COMPLETED') AND ($8='PARTNERSHIP_MANAGER' OR d.account_owner_id=$7)`,
    [input(form,'project',id),`${kind}: ${start} to ${end}`,start,end,due,field(form,'mode')==='DUE'?'DUE':'DRAFT',me.user_id,me.role], 'The funded project is unavailable.');
}

async function draftReport(form: FormData) {
  const me = await actor(partnerships);
  await change(me, `UPDATE reports r SET status='DRAFT',updated_at=now() FROM projects p JOIN donors d ON d.id=p.donor_id
    WHERE r.id=$1 AND r.project_id=p.id AND r.status='DUE' AND ($2='PARTNERSHIP_MANAGER' OR d.account_owner_id=$3)`,
    [input(form,'report',id),me.role,me.user_id], 'The scheduled report is unavailable.');
}

async function publishReport(form: FormData) {
  const me = await actor(['PARTNERSHIP_MANAGER']);
  const report = input(form,'report',id);
  const explanation = input(form,'explanation',notes);
  await transaction(async client => {
    const snapshot = await reportSnapshot(client,report,explanation,me.user_id);
    if (!snapshot) throw new Error('The draft is unavailable.');
    await client.query(`UPDATE reports SET status='PUBLISHED',snapshot=$1,published_by=$2,published_at=$4,updated_at=now()
      WHERE id=$3`, [JSON.stringify(snapshot),me.user_id,report,snapshot.publishedAt]);
  }, me.user_id, true);
}

async function saveReceiverOrganization(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  const name = input(form,'name',label);
  const type = input(form,'type',z.enum(['COMPANY','INSTITUTION','NONPROFIT','OTHER']));
  const location = input(form,'location',z.string().max(150)) || null;
  const description = input(form,'description',notes) || null;
  const receiver = field(form,'receiver');
  if (receiver) {
    await change(me,`UPDATE receiver_organizations SET name=$1,organization_type=$2,location=$3,description=$4,updated_at=now()
      WHERE id=$5`,[name,type,location,description,input(form,'receiver',id)],'The organization is unavailable.');
    return;
  }
  await change(me,`INSERT INTO receiver_organizations(name,organization_type,location,description) VALUES($1,$2,$3,$4)`,
    [name,type,location,description],'The organization could not be created.');
}

async function assignReceiver(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  await change(me,`UPDATE projects SET receiver_id=$1,updated_at=now()
    WHERE id=$2 AND status<>'CANCELLED' AND (receiver_id IS NULL OR status IN ('DRAFT','READY'))
      AND EXISTS(SELECT 1 FROM receiver_organizations WHERE id=$1)`,
    [input(form,'receiver',id),input(form,'project',id)],'The receiver assignment is unavailable or locked.');
}

async function recordDeliveryEntry(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  const project = input(form,'project',id);
  const entryDay = input(form,'day',day);
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format();
  if (entryDay>today) throw new FieldError('day','Choose today or an earlier date.');
  const description = input(form,'description',z.string().min(2).max(500));
  const spent = field(form,'spent') ? input(form,'spent',z.string().regex(/^\d{1,12}(\.\d{1,2})?$/,'Enter a nonnegative INR amount with at most two decimal places.')) : '0';
  const minutes = field(form,'minutes') ? input(form,'minutes',count) : 0;
  if (Number(spent)===0 && minutes===0) throw new Error('Enter an amount spent or work time greater than zero.');
  const entry = input(form,'entry',id);
  await transaction(async client => {
    const available = await client.query(`SELECT id FROM projects WHERE id=$1 AND receiver_id IS NOT NULL
      AND status IN ('ACTIVE','COMPLETED') FOR UPDATE`,[project]);
    if (!available.rowCount) throw new Error('Assign a receiver to an active or completed project first.');
    const saved = await client.query(`INSERT INTO project_delivery_entries(id,project_id,entry_on,description,spent_inr,work_minutes,recorded_by)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(id) DO NOTHING`,[entry,project,entryDay,description,spent,minutes,me.user_id]);
    if (saved.rowCount) return;
    const retry = await client.query(`SELECT 1 FROM project_delivery_entries WHERE id=$1 AND project_id=$2 AND entry_on=$3
      AND description=$4 AND spent_inr=$5 AND work_minutes=$6 AND recorded_by=$7 AND voided_at IS NULL`,
    [entry,project,entryDay,description,spent,minutes,me.user_id]);
    if (!retry.rowCount) throw new Error('This entry has already been used. Refresh the page to record another entry.');
  },me.user_id);
}

async function voidDeliveryEntry(form: FormData) {
  const me = await actor(['OPERATIONS_MANAGER']);
  await change(me,`UPDATE project_delivery_entries SET voided_at=now(),voided_by=$1,void_reason=$2
    WHERE id=$3 AND project_id=$4 AND voided_at IS NULL`,[me.user_id,input(form,'reason',z.string().min(2).max(500)),
    input(form,'entry',id),input(form,'project',id)],'The delivery entry is unavailable or already voided.');
}

const formActions = {createProposal,decide,saveDonor,createRequest,closeRequest,requestAssessment,requestAssessmentCost,allocateAssessmentCost,assignAssessment,submitAssessment,
  approveAssessment,assignLead,saveInventory,saveMilestone,createTask,completeProject,submitProgress,review,createReport,draftReport,publishReport,
  saveReceiverOrganization,assignReceiver,recordDeliveryEntry,voidDeliveryEntry};

export async function submitPortalForm(action: string, form:FormData) {
  if (!Object.hasOwn(formActions,action)) return {message:'This action is unavailable.',ok:false,status:404};
  try {
    await formActions[action as keyof typeof formActions](form);
    return {message:action==='submitProgress'?'Submitted for review.':'Saved.',ok:true,status:200};
  } catch (error) {
    if(error instanceof FieldError)return {message:error.message,field:error.fieldName,ok:false,status:400};
    if (error instanceof PermissionError) return {message:error.message,ok:false,status:403};
    if (error instanceof z.ZodError) return {message:error.issues[0]?.message || 'Check the form fields.',ok:false,status:400};
    if (error instanceof Error && 'digest' in error) throw error;
    if (error instanceof Error && 'code' in error) {
      const message = error.code==='23505' ? 'This record already exists or is awaiting review.' : 'The change could not be saved. Check the current status and try again.';
      return {message,ok:false,status:error.code==='23505'?409:400};
    }
    return {message:error instanceof Error?error.message:'The change could not be saved.',ok:false,status:400};
  }
}

