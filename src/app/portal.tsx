import { fundingProjectFit } from '@/services/funding';
import PortalLink from '@/components/layout/portal-link';
import { currentProfile, portal } from '@/lib/session';
import { pool } from '@/lib/db';
import FundingLocationInput from '@/components/forms/funding-location-input';
import FundingSectorInput from '@/components/forms/funding-sector-input';
import { redirect } from 'next/navigation';
import SignOutButton from '@/components/layout/sign-out-button';
import PortfolioHealth from '@/components/charts/portfolio-health';
import { BarComparisonCard, chartPalette, DonutChartCard } from '@/components/charts/dashboard-charts';
import MutationForm from '@/components/forms/mutation-form';
import RecordFormDialog from '@/components/forms/record-form-dialog';
import ExpandableCard from '@/components/layout/expandable-card';
import CloseOffer from '@/components/forms/close-offer';
import ProjectPlan from '@/components/forms/project-plan';
import { ProjectDelivery, ReceiverOrganizations } from '@/components/forms/receiver-management';
import Refresh from './refresh';
import CollapsibleShell from '@/components/layout/collapsible-shell';
import PortalHeader from '@/components/layout/portal-header';
import Matching from '@/components/forms/matching';
import ProgressForm from '@/components/forms/progress-form';
import { AlertTriangle, CalendarClock, CheckCircle2, CircleUserRound, ClipboardCheck, ClipboardList, FileCheck2, FolderKanban, History, House, IndianRupee, Send } from 'lucide-react';
import { projectHealth } from '@/services/health';
import { pageNumber } from '@/lib/portal-pagination';
import { readPortalList } from '@/services/portal-list';
import { ListFilters, ListPager } from '@/components/layout/list-controls';
const money=(x:unknown)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(x||0));
const date=(x:unknown)=>x?new Date(String(x)).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}):'Not set';
type OfferAssessment = {
  id:string; status:string; cost_inr:string|null; cost_reason:string|null; cost_allocated_at:string|null;
};
export default async function Portal({kind,section='overview',query='',page='1',match,status='',offerFilters={}}:{kind:'partnerships'|'operations'|'donor';section?:string;query?:string;page?:string;match?:string;status?:string;offerFilters?:{sector?:string;executive?:string;donor?:string}}) {
 const me=await currentProfile();if(portal(me.role)!==`/${kind}`)redirect(portal(me.role));
 const isManager=me.role==='PARTNERSHIP_MANAGER', exec=me.role==='PARTNERSHIP_EXEC', donor=me.role==='DONOR', ops=me.role==='OPERATIONS_MANAGER',lead=me.role==='TEAM_LEAD',worker=me.role==='FIELD_WORKER';
 const partnership=isManager||exec;
 const search=String(query).trim().slice(0,150);
 const currentPage=pageNumber(page);
 const requestScope=`(($1='DONOR' AND r.donor_id=$2) OR $1='PARTNERSHIP_MANAGER' OR ($1='PARTNERSHIP_EXEC' AND d.account_owner_id=$3))`;
 const reportScope=`(($1='DONOR' AND p.donor_id=$2 AND r.status='PUBLISHED') OR $1='PARTNERSHIP_MANAGER' OR ($1='PARTNERSHIP_EXEC' AND d.account_owner_id=$3))`;
 const access=[me.role,me.donor_id,me.user_id];
 const preferredSector=String(offerFilters.sector??'').trim().slice(0,150);
 const relationshipExecutive=partnership?String(offerFilters.executive??'').slice(0,150):'';
 const fundingDonor=partnership?String(offerFilters.donor??'').slice(0,36):'';
 const proposalScope=`FROM proposals pr JOIN funding_requests r ON r.id=pr.request_id JOIN donors d ON d.id=r.donor_id WHERE ${requestScope}`;
 const statusOptions:Record<string,string[]>={
   requests:['OPEN','CLOSED'],proposals:['SENT','ACCEPTED','DECLINED','WITHDRAWN'],reports:donor?['PUBLISHED']:['DUE','DRAFT','PUBLISHED','NOT_APPLICABLE'],
   assessments:['REQUESTED','IN_PROGRESS','SUBMITTED','RETURNED','APPROVED'],tasks:['NOT_STARTED','IN_PROGRESS','BLOCKED','COMPLETED'],history:['PENDING','APPROVED','RETURNED'],
   reviews:['PENDING'],donors:[]
 };
 const proposalStatusLabels:Record<string,string>=donor?{SENT:'RECEIVED'}:{};
 const appliedStatus=Object.hasOwn(statusOptions,section)&&statusOptions[section].includes(status)?status:'';
 const list=<Row extends import('pg').QueryResultRow>(name:string,sql:string,params:unknown[],order:string,allowed:boolean)=>
   readPortalList<Row>(sql,params,{active:section===name&&allowed,query:search,status:appliedStatus,page:currentPage,order});
 const [requestResults,proposalResults,assessmentResults,taskResults,reviewResults,historyResults,reportResults,donorResults]=await Promise.all([
   list('requests',`SELECT r.*, d.name AS donor,owner.name AS owner_name,
     COALESCE((SELECT sum(amount_inr) FROM proposals WHERE request_id=r.id AND status='ACCEPTED'),0) AS allocated,
     COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id,'status',a.status,'cost_inr',a.cost_inr::text,
       'cost_reason',a.cost_reason,'cost_allocated_at',a.cost_allocated_at) ORDER BY a.created_at,a.id)
       FROM assessments a WHERE a.request_id=r.id),'[]'::jsonb) AS assessment_costs,
     concat_ws(' ',d.name,r.preferred_vertical,r.preferred_location,r.preferred_place_label,r.notes) search_text,r.status list_status
     FROM funding_requests r JOIN donors d ON d.id=r.donor_id
     JOIN "user" owner ON owner.id=d.account_owner_id WHERE ${requestScope}
     AND ($4='' OR r.preferred_vertical=$4) AND ($5='' OR d.account_owner_id=$5) AND ($6='' OR d.id::text=$6)`,
     [...access,preferredSector,relationshipExecutive,fundingDonor],'created_at DESC,id DESC',donor||partnership),
   list('proposals',`SELECT pr.id,pr.amount_inr,pr.status,pr.scope_snapshot,pr.created_at,pr.decision_at,d.name AS donor,
     concat_ws(' ',d.name,pr.scope_snapshot->>'title',pr.scope_snapshot->>'site') search_text,pr.status list_status ${proposalScope}`,
     access,'created_at DESC,id DESC',donor||partnership),
   list('assessments',`SELECT a.*,r.status AS offer_status,r.preferred_location AS offer_location,lead.name AS lead_name,
     to_char(a.planned_start,'YYYY-MM-DD') start_date,to_char(a.planned_end,'YYYY-MM-DD') end_date,d.name donor,
     concat_ws(' ',d.name,a.site,a.vertical,a.needs) search_text,a.status list_status FROM assessments a JOIN funding_requests r ON r.id=a.request_id
     JOIN donors d ON d.id=r.donor_id LEFT JOIN "user" lead ON lead.id=a.lead_id
     WHERE $1='OPERATIONS_MANAGER' OR a.lead_id=$2`,[me.role,me.user_id],'created_at DESC,id DESC',ops||lead),
   list('tasks',`SELECT t.*,p.title AS project,t.verified_pct AS progress,concat_ws(' ',t.title,t.description,p.title) search_text,t.status list_status
     FROM verified_tasks t JOIN milestones m ON m.id=t.milestone_id JOIN projects p ON p.id=m.project_id
     WHERE t.assignee_id=$1`,[me.user_id],'due_on NULLS LAST,id',worker),
   list('reviews',`SELECT u.id,u.claimed_pct,u.note,u.blocker,t.title,p.title AS project,u.created_at,
     COALESCE((SELECT json_agg(json_build_object('id',e.id,'name',e.file_name)) FROM evidence e WHERE e.update_id=u.id),'[]') AS evidence,
     concat_ws(' ',t.title,p.title,u.note) search_text,u.review_status list_status
     FROM progress_updates u JOIN tasks t ON t.id=u.task_id JOIN milestones m ON m.id=t.milestone_id JOIN projects p ON p.id=m.project_id
     WHERE u.review_status='PENDING' AND u.submitted_by<>$1 AND ($2='OPERATIONS_MANAGER' OR p.lead_id=$1)`,
     [me.user_id,me.role],'created_at,id',ops||lead),
   list('history',`SELECT u.id,u.claimed_pct,u.note,u.review_status,u.review_note,u.created_at,t.title,
     concat_ws(' ',t.title,u.note,u.review_note) search_text,u.review_status list_status
     FROM progress_updates u JOIN tasks t ON t.id=u.task_id WHERE u.submitted_by=$1`,[me.user_id],'created_at DESC,id DESC',worker),
   list('reports',`SELECT r.id,r.status,r.period_label,to_char(r.due_on,'YYYY-MM-DD') due_date,p.title,r.created_at,
     concat_ws(' ',p.title,r.period_label) search_text,r.status list_status FROM reports r JOIN projects p ON p.id=r.project_id
     LEFT JOIN donors d ON d.id=p.donor_id
     WHERE ${reportScope}`,access,'created_at DESC,id DESC',donor||partnership),
   list<NonNullable<Parameters<typeof DonorFields>[0]['donor']>>('donors',`SELECT d.id,d.name,d.contact_name,d.contact_email,d.account_owner_id,owner.name AS owner_name,
     concat_ws(' ',d.name,d.contact_name,d.contact_email,owner.name) search_text,'' list_status
     FROM donors d JOIN "user" owner ON owner.id=d.account_owner_id
     WHERE $1='PARTNERSHIP_MANAGER' OR d.account_owner_id=$2`,[me.role,me.user_id],'name,id',partnership)
 ]);
 const requests=section==='matching'&&partnership?(await pool.query(`
   SELECT r.*,d.name donor,COALESCE((SELECT sum(amount_inr) FROM proposals WHERE request_id=r.id AND status='ACCEPTED'),0) allocated
   FROM funding_requests r JOIN donors d ON d.id=r.donor_id WHERE r.status='OPEN' AND ${requestScope}
   ORDER BY r.created_at DESC,r.id`,access)).rows:requestResults.items;
 const [proposals,assessments,tasks,reviews,history,reports]=[proposalResults,assessmentResults,taskResults,reviewResults,historyResults,reportResults].map(result=>result.items);
 const selectedOffer=section==='matching' ? requests.find(request=>request.id===match) : undefined;
 const candidates=selectedOffer&&partnership?(await pool.query(`
   SELECT p.id,p.title,p.site,p.district,p.state,p.scope,p.vertical,p.estimate_inr,p.target_beneficiaries
   FROM projects p CROSS JOIN funding_requests r
   WHERE r.id=$1 AND ${fundingProjectFit} ORDER BY p.title,p.id`,[selectedOffer.id])).rows:[];
 const countBySection:Record<string,number>={requests:requestResults.count,proposals:proposalResults.count,
   assessments:assessmentResults.count,tasks:taskResults.count,reviews:reviewResults.count,history:historyResults.count,
   reports:reportResults.count,donors:donorResults.count};
 const projects=(await pool.query(`SELECT p.id,p.title,p.site,p.vertical,p.scope,p.target_beneficiaries,p.status,p.allocated_inr,p.lead_id,p.estimate_inr,p.district,p.state,owner.name AS owner_name,
    COALESCE(round(sum(m.weight*m.verified_pct)/NULLIF(sum(m.weight),0)),0) progress, lead.name AS lead_name
    FROM projects p LEFT JOIN verified_milestones m ON m.project_id=p.id
    LEFT JOIN "user" lead ON lead.id=p.lead_id
    LEFT JOIN assessments a ON a.id=p.assessment_id
    LEFT JOIN funding_requests source ON source.id=a.request_id
    LEFT JOIN donors d ON d.id=COALESCE(p.donor_id,source.donor_id)
    LEFT JOIN "user" owner ON owner.id=d.account_owner_id
    WHERE ($1='DONOR' AND p.donor_id=$2) OR $1='PARTNERSHIP_MANAGER' OR ($1='PARTNERSHIP_EXEC' AND d.account_owner_id=$3)
      OR ($1='OPERATIONS_MANAGER' AND p.status<>'CANCELLED') OR ($1='TEAM_LEAD' AND p.lead_id=$3)
    GROUP BY p.id,lead.name,owner.name ORDER BY p.created_at DESC,p.id`,[me.role,me.donor_id,me.user_id])).rows;
 const businessDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const nextWeek=new Date(Date.parse(businessDate+'T00:00:00Z')+7*86400000).toISOString().slice(0,10);
 const matchingProjects=projects.filter(project=>[project.title,project.site,project.vertical,project.status]
   .some(value=>String(value||'').toLowerCase().includes(String(query).trim().toLowerCase())));
 const lastPage=Math.max(1,Math.ceil(matchingProjects.length/8));
 const projectPage=Math.min(lastPage,Math.max(1,Math.trunc(Number(page))||1));
 const visibleProjects=matchingProjects.slice((projectPage-1)*8,projectPage*8);
 const projectIds=(section==='projects'?visibleProjects:projects).map(project=>project.id);
 const milestones=projectIds.length && ['projects','overview'].includes(section) ? (await pool.query(`SELECT m.*,
   to_char(m.due_on,'YYYY-MM-DD') AS due_date, COALESCE(jsonb_agg(jsonb_build_object(
     'id',t.id,'title',t.title,'description',t.description,'assignee_id',t.assignee_id,'assignee_name',u.name,'target_description',t.target_description,
     'due_date',to_char(t.due_on,'YYYY-MM-DD'),'verified_pct',t.verified_pct,'blocker',t.blocker,
     'pending_hours',extract(epoch from now()-t.pending_since)/3600
   ) ORDER BY t.due_on,t.id) FILTER(WHERE t.id IS NOT NULL),'[]') tasks
   FROM verified_milestones m LEFT JOIN verified_tasks t ON t.milestone_id=m.id LEFT JOIN "user" u ON u.id=t.assignee_id
   WHERE m.project_id=ANY($1::uuid[]) GROUP BY m.id,m.project_id,m.title,m.description,m.due_on,m.weight,m.verified_pct,m.task_count,
      m.start_on,m.sort_order,m.legacy_status,m.source_key,m.created_at,m.updated_at
   ORDER BY m.sort_order,m.created_at,m.id`,[projectIds])).rows : [];
 for (const project of projects) {
   project.milestones = milestones.filter(m=>m.project_id===project.id);
   const plan = milestones.filter(m=>m.project_id===project.id);
   const tasks = plan.flatMap(m=>m.tasks as {title:string;due_date:string|null;verified_pct:number;blocker:string|null;pending_hours:number|null}[]);
   project.health = projectHealth({
     completed:project.status==='COMPLETED',hasPlan:project.status==='ACTIVE'&&plan.length>0,businessDate,
     items:[...plan,...tasks].map(item=>({title:item.title,dueOn:item.due_date,progress:Number(item.verified_pct),blocker:item.blocker?(donor?'Site follow-up required':item.blocker):null})),
     pendingReviewHours:donor?[]:tasks.map(task=>Number(task.pending_hours))
   });
 }
 const projectEvidence=section==='projects' && projectIds.length ? (await pool.query(`SELECT m.project_id,e.id,e.file_name
   FROM evidence e JOIN progress_updates u ON u.id=e.update_id JOIN tasks t ON t.id=u.task_id JOIN milestones m ON m.id=t.milestone_id
   WHERE m.project_id=ANY($1::uuid[]) AND u.review_status='APPROVED' AND (NOT $2::boolean OR e.donor_visible)
   ORDER BY e.created_at DESC LIMIT 100`,[projectIds,donor])).rows : [];
 const healthCounts=['RED','AMBER','GREEN','UNKNOWN','COMPLETED'].map(status=>({status,count:projects.filter(project=>project.health.status===status).length}));
 const people=ops||lead?(await pool.query(`SELECT pr.user_id,pr.role,u.name FROM profiles pr JOIN "user" u ON u.id=pr.user_id WHERE pr.role IN ('TEAM_LEAD','FIELD_WORKER') AND pr.active AND ($1='OPERATIONS_MANAGER' OR (pr.role='FIELD_WORKER' AND pr.supervisor_id=$2)) ORDER BY u.name`,[me.role,me.user_id])).rows:[];
 const executives=isManager&&section==='donors'?(await pool.query(`
   SELECT p.user_id,u.name FROM profiles p JOIN "user" u ON u.id=p.user_id WHERE p.role='PARTNERSHIP_EXEC' AND p.active ORDER BY u.name`)).rows:[];
 const donorOptions=section==='requests'&&(donor||partnership)?(await pool.query<{
   id:string;name:string;account_owner_id:string;owner_name:string;sectors:string[];
 }>(`SELECT d.id,d.name,d.account_owner_id,owner.name AS owner_name,
       ARRAY(SELECT DISTINCT r.preferred_vertical FROM funding_requests r WHERE r.donor_id=d.id AND r.preferred_vertical IS NOT NULL) AS sectors
     FROM donors d JOIN "user" owner ON owner.id=d.account_owner_id
     WHERE ($1='DONOR' AND d.id=$2) OR $1='PARTNERSHIP_MANAGER' OR ($1='PARTNERSHIP_EXEC' AND d.account_owner_id=$3)
     ORDER BY d.name,d.id`,access)).rows:[];
 const offerFilterFields=[
   {name:'sector',label:'Preferred sector',allLabel:'All sectors',value:preferredSector,
    options:[...new Set(donorOptions.flatMap(option=>option.sectors))].sort((a,b)=>a.localeCompare(b)).map(value=>({value,label:value}))},
   ...(partnership?[{name:'executive',label:'Relationship executive',allLabel:'All executives',value:relationshipExecutive,
    options:[...new Map(donorOptions.map(option=>[option.account_owner_id,option.owner_name]))].map(([value,label])=>({value,label})).sort((a,b)=>a.label.localeCompare(b.label))},
   {name:'donor',label:'Donor',allLabel:'All donors',value:fundingDonor,
    options:donorOptions.map(option=>({value:option.id,label:option.name}))}]:[]),
 ];
 const donors=donorResults.items;
 const overviewFunding=section==='overview'&&(donor||partnership)?(await pool.query(`
   SELECT (SELECT count(*) FROM funding_requests r JOIN donors d ON d.id=r.donor_id WHERE ${requestScope}) AS requests, COALESCE((SELECT sum(r.budget_inr) FROM funding_requests r JOIN donors d ON d.id=r.donor_id WHERE ${requestScope}),0) AS offered_inr, COALESCE((SELECT sum(pr.amount_inr) ${proposalScope} AND pr.status='ACCEPTED'),0) AS allocated_inr, (SELECT count(*) ${proposalScope} AND pr.status='ACCEPTED') AS accepted_proposals, (SELECT count(*) ${proposalScope} AND pr.status='DECLINED') AS declined_proposals,
     (SELECT count(*) ${proposalScope} AND pr.status='SENT') AS pending,
     (SELECT count(*) FROM reports r JOIN projects p ON p.id=r.project_id LEFT JOIN donors d ON d.id=p.donor_id WHERE ${reportScope} AND r.status='PUBLISHED') AS published,
     (SELECT count(*) FROM reports r JOIN projects p ON p.id=r.project_id LEFT JOIN donors d ON d.id=p.donor_id WHERE ${reportScope} AND r.status IN ('DUE','DRAFT') AND r.due_on<$4::date) AS overdue,
     (SELECT count(*) FROM reports r JOIN projects p ON p.id=r.project_id LEFT JOIN donors d ON d.id=p.donor_id WHERE ${reportScope} AND r.status IN ('DUE','DRAFT') AND r.due_on BETWEEN $4::date AND $5::date) AS upcoming
   `,[...access,businessDate,nextWeek])).rows[0]:null;
 const overviewWork=section==='overview'&&(worker||ops||lead)?(await pool.query(`
   SELECT (SELECT count(*) FROM verified_tasks WHERE assignee_id=$2) AS assigned, (SELECT count(*) FROM verified_tasks WHERE assignee_id=$2 AND status='IN_PROGRESS') AS in_progress, (SELECT count(*) FROM verified_tasks WHERE assignee_id=$2 AND status='BLOCKED') AS blocked,
     (SELECT count(*) FROM verified_tasks WHERE assignee_id=$2 AND verified_pct=100) AS done,
     (SELECT count(*) FROM assessments WHERE status IN ('REQUESTED','SUBMITTED','IN_PROGRESS','RETURNED') AND ($1='OPERATIONS_MANAGER' OR lead_id=$2)) AS assessments,
     (SELECT count(*) FROM progress_updates u JOIN tasks t ON t.id=u.task_id JOIN milestones m ON m.id=t.milestone_id JOIN projects p ON p.id=m.project_id
       WHERE u.review_status='PENDING' AND ($1='OPERATIONS_MANAGER' OR p.lead_id=$2)) AS reviews`,[me.role,me.user_id])).rows[0]:null;
 const overviewDescription = worker
   ? 'See your assigned tasks and how many you have completed.'
   : donor
     ? 'See your active projects, pending proposals, and published reports.'
     : partnership
       ? 'Monitor project health, committed funding, pending proposals, and report deadlines.'
       : 'Monitor active projects, open assessments, and progress awaiting review.';
 const nav = [
   {id:'overview',label:'Overview',description:overviewDescription},
   ...(donor||partnership?[{id:'requests',label:'Funding offers',description:'Record funding offers and track allocated and remaining budgets.'}]:[]),
   ...(partnership?[
     {id:'donors',label:'Donor accounts',description:'View donor organizations, their contacts, and relationship assignments.'},
     {id:'matching',label:'Project matching',description:'Find eligible projects for a funding offer or request a needs assessment.'}
   ]:[]),
   ...(isManager?[{id:'team',label:'Partnerships team',description:'Review each team member’s donor accounts, funding offers, projects, and reports.'}]:[]),
   ...(ops||lead?[{id:'assessments',label:'Assessments',description:'Track site needs and proposed deliverables as assessments move through review.'}]:[]),
   ...(donor||partnership?[{id:'proposals',label:'Proposals',description:donor
     ? 'Review project proposals, accept or decline them, and view past decisions.'
     : 'Track proposals sent to donors and see their decisions.'}]:[]),
   ...(!worker?[{id:'projects',label:'Projects',description:donor
     ? 'View your funded projects, verified milestones, and shared evidence.'
     : 'Browse projects and review their milestones, verified progress, and risks.'}]:[]),
   ...(ops?[{id:'receivers',label:'Receivers',description:'Manage the organizations that benefit from your projects.'}]:[]),
   ...(worker?[
     {id:'tasks',label:'My tasks',description:'View your assigned tasks, check due dates, and submit progress updates.'},
     {id:'history',label:'Submission history',description:'See your previous progress updates, review decisions, and reviewer feedback.'}
   ]:[]),
   ...(ops||lead?[
     {id:'reviews',label:'Review queue',description:'Review submitted progress and evidence, then approve or return each update.'},
     {id:'workload',label:'Workload',description:'See how active projects and open tasks are distributed across your team.'}
   ]:[]),
   ...(donor||partnership?[{id:'reports',label:'Reports',description:donor
     ? 'View and print published reports for your funded projects.'
     : 'Schedule reports, prepare drafts, and track publication deadlines.'}]:[]),
   {id:'profile',label:'Profile',description:'View your account name, email address, and portal role.'}
 ];
 const activeSection = section==='delivery'&&ops
   ? {id:'delivery',label:'Project delivery',description:'Manage the project’s receiver and log actual spending and work time.'}
   : nav.find(item=>item.id===section);
 if(!activeSection) redirect(`/${kind}`);
 const workload=section==='workload'?(await pool.query(`SELECT pr.user_id,pr.role,u.name,count(DISTINCT t.id)::int tasks,count(DISTINCT p.id)::int projects
   FROM profiles pr JOIN "user" u ON u.id=pr.user_id LEFT JOIN tasks t ON t.assignee_id=pr.user_id AND t.status<>'COMPLETED'
   LEFT JOIN projects p ON p.lead_id=pr.user_id AND p.status='ACTIVE' WHERE pr.active AND
   (($1='OPERATIONS_MANAGER' AND pr.role IN ('TEAM_LEAD','FIELD_WORKER')) OR ($1='TEAM_LEAD' AND pr.supervisor_id=$2))
   GROUP BY pr.user_id,u.name ORDER BY u.name`,[me.role,me.user_id])).rows:[];
 const team=isManager&&section==='team'?(await pool.query<{
   user_id:string;name:string;accounts:string[];
   projects:{title:string;site:string;status:string;donor:string}[];
   requests:{donor:string;sector:string|null;budget:string}[];
   reports:{title:string;period:string;status:string}[];
 }>(`SELECT pr.user_id,u.name,
    ARRAY(SELECT d.name FROM donors d WHERE d.account_owner_id=pr.user_id ORDER BY d.name,d.id) accounts,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('donor',d.name,'sector',r.preferred_vertical,'budget',r.budget_inr::text)
       ORDER BY d.name,r.created_at DESC,r.id)
       FROM funding_requests r JOIN donors d ON d.id=r.donor_id
       WHERE d.account_owner_id=pr.user_id AND r.status='OPEN'),'[]') requests,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('title',p.title,'site',p.site,'status',p.status,'donor',d.name) ORDER BY p.title,p.id)
       FROM projects p LEFT JOIN assessments a ON a.id=p.assessment_id LEFT JOIN funding_requests source ON source.id=a.request_id
       JOIN donors d ON d.id=COALESCE(p.donor_id,source.donor_id) WHERE d.account_owner_id=pr.user_id),'[]') projects,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('title',p.title,'period',r.period_label,'status',r.status) ORDER BY r.due_on,r.id)
       FROM reports r JOIN projects p ON p.id=r.project_id JOIN donors d ON d.id=p.donor_id
       WHERE d.account_owner_id=pr.user_id AND r.status IN ('DUE','DRAFT')),'[]') reports
    FROM profiles pr JOIN "user" u ON u.id=pr.user_id WHERE pr.role='PARTNERSHIP_EXEC' AND pr.active ORDER BY u.name`)).rows:[];
 const identity=section==='profile'?(await pool.query('SELECT name,email FROM "user" WHERE id=$1',[me.user_id])).rows[0]:null;
 const activeLabel=activeSection.label;
 const offeredTotal = Number(overviewFunding?.offered_inr || 0);
 const allocatedTotal = Number(overviewFunding?.allocated_inr || 0);
 const remainingTotal = Math.max(0, offeredTotal - allocatedTotal);
 const allocatedPct = offeredTotal > 0 ? Math.round((allocatedTotal / offeredTotal) * 100) : 0;
 const sectorMap = new Map<string, number>();
 for (const project of projects) {
   const sector = String(project.vertical || 'Other');
   sectorMap.set(sector, (sectorMap.get(sector) ?? 0) + 1);
 }
 const sectorSlices = [...sectorMap.entries()]
   .sort((a, b) => b[1] - a[1])
   .map(([label, value], index) => ({ label, value, color: chartPalette[index % chartPalette.length] }));
 const healthColorMap: Record<string, string> = {
   RED: 'var(--chart-red)',
   AMBER: 'var(--chart-amber)',
   GREEN: 'var(--chart-green)',
   UNKNOWN: 'var(--chart-slate)',
   COMPLETED: 'var(--chart-indigo)',
 };
 const projectStageSlices = [
   ['DRAFT','Draft','var(--chart-slate)'],
   ['READY','Ready for funding','var(--chart-sky)'],
   ['ACTIVE','Active','var(--chart-teal)'],
   ['COMPLETED','Completed','var(--chart-indigo)'],
   ['CANCELLED','Cancelled','var(--chart-red)'],
 ].map(([status,label,color]) => ({status,label,color,value:projects.filter(project=>project.status===status).length}))
   .filter(slice=>slice.status!=='CANCELLED'||slice.value>0);
 const projectProgressBars = projects
   .filter(p => p.status === 'ACTIVE' || p.status === 'COMPLETED')
   .slice(0, 6)
   .map(p => ({
     label: String(p.title).length > 22 ? `${String(p.title).slice(0, 21)}…` : String(p.title),
     value: Number(p.progress || 0),
     displayValue: `${p.progress}% verified`,
     color: healthColorMap[p.health.status] || 'var(--primary)',
   }));
 const workerAssigned = Number(overviewWork?.assigned || 0);
 const workerDone = Number(overviewWork?.done || 0);
 const workerInProgress = Number(overviewWork?.in_progress || 0);
 const workerBlocked = Number(overviewWork?.blocked || 0);
 const workerNotStarted = Math.max(0, workerAssigned - workerDone - workerInProgress - workerBlocked);
 const workerPct = workerAssigned > 0 ? Math.round((workerDone / workerAssigned) * 100) : 0;
 return <CollapsibleShell hasMobileBottomNav={worker} sidebar={<><div className="sidebarNavigation"><div className="brand"><span className="mark">✳</span> GroundTruth</div><p className="sideLabel">WORKSPACE</p>{nav.filter(item=>item.id!=='profile').map(item=><PortalLink key={item.id} className={section===item.id?'navActive':undefined} aria-current={section===item.id?'page':undefined} href={`/${kind}?section=${item.id}`}>{item.label}</PortalLink>)}</div><div className="sideFoot"><a className={`profileLink${section==='profile'?' navActive':''}`} href={`/${kind}?section=profile`} aria-current={section==='profile'?'page':undefined}><CircleUserRound size={20} aria-hidden="true"/> Profile</a><SignOutButton/></div></>}>{worker&&<nav className="fieldNav" aria-label="Field worker shortcuts">
  {[{id:'overview',label:'Home',Icon:House},{id:'tasks',label:'Tasks',Icon:ClipboardList},{id:'history',label:'Updates',Icon:History},{id:'profile',label:'Profile',Icon:CircleUserRound}].map(({id,label,Icon})=><PortalLink key={id} href={'/operations?section='+id} aria-current={section===id?'page':undefined}><Icon size={19} aria-hidden="true"/>{label}</PortalLink>)}
 </nav>}{section!=='profile'&&section!=='delivery'&&<Refresh/>}<main className="content" id="overview"><PortalHeader/><div className="pageHead"><div><p className="eyebrow">{kind.toUpperCase()} PORTAL</p><h1>{section==='overview'?(worker?'Your field work':'Your impact workspace'):activeLabel}</h1><p className="muted">{activeSection.description}</p></div><div className="role">{me.role.replaceAll('_',' ')}</div></div><div className="workspace">{section==='overview'&&<><div className="stats">
  <div><div className="statHead"><small>{worker?'ASSIGNED TASKS':'ACTIVE PROJECTS'}</small><span className="statIcon" aria-hidden="true">{worker?<ClipboardList size={15}/>:<FolderKanban size={15}/>}</span></div><strong>{worker?overviewWork?.assigned:projects.filter(p=>p.status==='ACTIVE').length}</strong><p className="statSub">{worker?`${workerPct}% completed`:`${projects.length} total in scope`}</p></div>
  <div><div className="statHead"><small>{worker?'COMPLETED TASKS':ops||lead?'OPEN ASSESSMENTS':'PENDING PROPOSALS'}</small><span className="statIcon" aria-hidden="true">{worker?<CheckCircle2 size={15}/>:ops||lead?<ClipboardCheck size={15}/>:<Send size={15}/>}</span></div><strong>{worker?overviewWork?.done:ops||lead?overviewWork?.assessments:overviewFunding?.pending}</strong><p className="statSub">{worker?`${workerInProgress} in progress`:ops||lead?'Awaiting site or ops action':'Awaiting donor decision'}</p></div>
  {!worker&&<div><div className="statHead"><small>{donor?'PUBLISHED REPORTS':ops||lead?'AWAITING REVIEW':'COMMITTED FUNDING'}</small><span className="statIcon" aria-hidden="true">{donor?<FileCheck2 size={15}/>:ops||lead?<ClipboardCheck size={15}/>:<IndianRupee size={15}/>}</span></div><strong>
    {donor?overviewFunding?.published:ops||lead?overviewWork?.reviews:money(projects.reduce((total,p)=>total+Number(p.allocated_inr||0),0))}
  </strong><p className="statSub">{donor?'Ready to view & print':ops||lead?'Field submissions pending':`${allocatedPct}% of offered budget`}</p></div>}
  {partnership&&<>
    <div><div className="statHead"><small>OVERDUE REPORTS</small><span className="statIcon" aria-hidden="true"><AlertTriangle size={15}/></span></div><strong>{overviewFunding?.overdue}</strong><p className="statSub">Past scheduled due date</p></div>
    <div><div className="statHead"><small>REPORTS DUE IN SEVEN DAYS</small><span className="statIcon" aria-hidden="true"><CalendarClock size={15}/></span></div><strong>{overviewFunding?.upcoming}</strong><p className="statSub">Upcoming publication window</p></div>
  </>}
 </div>
  {(donor||partnership)&&<div className="dashboardGrid">
    <DonutChartCard
      eyebrow="FUNDING"
      title="Budget utilization"
      subtitle="Allocated proposals vs. remaining indicative offer"
      centerValue={`${allocatedPct}%`}
      centerLabel="Allocated"
      slices={[
        {label:'Allocated',value:allocatedTotal,displayValue:money(allocatedTotal),color:'var(--chart-green)'},
        {label:'Remaining',value:remainingTotal,displayValue:money(remainingTotal),color:'var(--chart-sky)'},
      ]}
    />
    <DonutChartCard
      eyebrow="PORTFOLIO MIX"
      title="Projects by sector"
      subtitle="Distribution across CSR verticals"
      centerValue={String(projects.length)}
      centerLabel="Projects"
      slices={sectorSlices}
    />
    <DonutChartCard
      eyebrow="PROPOSALS"
      title="Proposal pipeline"
      subtitle="Current proposal decisions"
      centerValue={String(Number(overviewFunding?.pending||0)+Number(overviewFunding?.accepted_proposals||0)+Number(overviewFunding?.declined_proposals||0))}
      centerLabel="Proposals"
      slices={[
        {label:'Accepted',value:Number(overviewFunding?.accepted_proposals||0),color:'var(--chart-green)'},
        {label:'Pending',value:Number(overviewFunding?.pending||0),color:'var(--chart-amber)'},
        {label:'Declined',value:Number(overviewFunding?.declined_proposals||0),color:'var(--chart-red)'},
      ]}
    />
    <BarComparisonCard
      eyebrow="VERIFIED PROGRESS"
      title="Project completion"
      subtitle="Approved milestone progress (%)"
      maxValue={100}
      items={projectProgressBars}
    />
  </div>}
  {(ops||lead)&&<div className="dashboardGrid">
    <DonutChartCard
      eyebrow="PORTFOLIO"
      title="Project pipeline"
      subtitle="Projects by stage"
      centerValue={String(projects.length)}
      centerLabel="Projects"
      slices={projectStageSlices}
      emptyText="No projects in your portfolio yet."
    />
    <BarComparisonCard
      eyebrow="VERIFIED PROGRESS"
      title="Active project progress"
      subtitle="Approved milestone completion (%)"
      maxValue={100}
      showTrack
      items={projectProgressBars}
    />
  </div>}
  {worker&&<div className="dashboardGrid">
    <DonutChartCard
      eyebrow="MY WORK"
      title="Task completion"
      subtitle="Current status of your assigned tasks"
      centerValue={`${workerPct}%`}
      centerLabel="Completed"
      slices={[
        {label:'Completed',value:workerDone,color:'var(--chart-green)'},
        {label:'In progress',value:workerInProgress,color:'var(--chart-teal)'},
        {label:'Not started',value:workerNotStarted,color:'var(--chart-slate)'},
        {label:'Blocked',value:workerBlocked,color:'var(--chart-red)'},
      ]}
    />
  </div>}
</>}
 {section!=='requests'&&Object.hasOwn(countBySection,section)&&<ListFilters section={section} query={search} status={appliedStatus} options={statusOptions[section]} statusLabels={section==='proposals'?proposalStatusLabels:undefined}/>}
 {section==='requests'&&(<section id="requests" className="card">
   <div className="fundingOfferHeader">
     <div><p className="eyebrow">BUDGET FIRST</p><h2>Funding offers</h2></div>
     <RecordFormDialog operation="createRequest" triggerLabel="Create commitment" dialogTitle="Create commitment"
       submitLabel="Record offer" successText="Funding offer recorded." triggerClassName="fundingOfferTrigger" formClassName="fundingOfferForm">
       {!donor&&<label>Donor<select name="donor" required defaultValue=""><option value="" disabled>Select donor</option>
         {donorOptions.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>}
       <label>Indicative budget (INR)<input name="budget" type="number" min="0.01" step="0.01" required/></label>
       <FundingSectorInput/><FundingLocationInput/>
       <p className="muted fundingLocationHelp" id="funding-location-help">If there is no matching project, Partnerships can request a needs assessment.</p>
       <label className="offerNotes">Offer notes<textarea name="notes" rows={6} maxLength={2000}/></label>
     </RecordFormDialog>
   </div>
   <ListFilters section={section} query={search} status={appliedStatus} options={statusOptions.requests} filters={offerFilterFields}/>
   {!requests.length&&<p className="muted">No offers match these filters.</p>}
   <div className="grid">{requests.map(r=>{
     const assessmentCosts=r.assessment_costs as OfferAssessment[];
     return <article key={r.id} className="item">
     <b>{r.donor}</b> <span className="badge">{r.status}</span>
     <p>{r.preferred_vertical} · {r.preferred_place_label||r.preferred_location}</p>
     <div className="amount">{money(r.budget_inr)} <small>offered</small></div>
     <p>{money(r.allocated)} allocated · {money(Number(r.budget_inr)-Number(r.allocated))} remaining</p>
     {partnership&&r.owner_name&&<p>Relationship owner: {r.owner_name}</p>}
     {assessmentCosts.map(a=><div key={a.id}>
       <p><strong>Needs assessment</strong> · {a.status.replaceAll('_',' ')}</p>
       {a.cost_inr&&<p>{money(a.cost_inr)} assessment cost · {a.cost_allocated_at?'Allocated by donor':'Awaiting donor allocation'}</p>}
       {a.cost_reason&&<p>{a.cost_reason}</p>}
       {!a.cost_inr&&r.status==='OPEN'&&<p>Waiting for Operations to request the assessment cost.</p>}
       {donor&&r.status==='OPEN'&&a.cost_inr&&!a.cost_allocated_at&&<MutationForm operation="allocateAssessmentCost">
         <input type="hidden" name="request" value={r.id}/>
         <input type="hidden" name="assessment" value={a.id}/>
         <input type="hidden" name="cost" value={a.cost_inr}/>
         <p className="muted">This allocation covers assessment expenses separately from the project funding offer.</p>
         <button>Allocate assessment cost</button>
       </MutationForm>}
     </div>)}
     {donor&&r.status==='OPEN'&&!assessmentCosts.length&&<details>
       <summary>Request a needs assessment</summary>
       <MutationForm operation="requestAssessment">
         <input type="hidden" name="request" value={r.id}/>
         <label>Assessment brief<textarea name="needs" maxLength={2000}/></label>
         <p className="muted">Operations will request assessment expenses. You’ll need to allocate them before closing this offer.</p>
         <button>Request assessment</button>
       </MutationForm>
     </details>}
     {r.status==='OPEN'&&<CloseOffer request={r.id} hasAssessment={assessmentCosts.length>0}
       hasUnallocatedCost={assessmentCosts.some(a=>!a.cost_allocated_at)}/>}
   </article>})}</div>
 </section>)}
 {section==='matching'&&((isManager||exec)&&<Matching requests={requests} candidates={candidates} selected={match}/>)}
 {section==='matching'&&((isManager||exec)&&<section className="card"><h2>Request a need assessment</h2><MutationForm operation="requestAssessment" className="formgrid filterToolbar"><label>Funding offer<select name="request" required defaultValue=""><option value="" disabled>Select offer</option>{requests.map(r=><option key={r.id} value={r.id}>{r.donor} · {r.preferred_vertical}</option>)}</select></label><label>Assessment brief<input name="needs" maxLength={2000}/></label><button disabled={!requests.length}>Request assessment</button></MutationForm></section>)}
 {section==='assessments'&&((ops||lead)&&<section className="card"><p className="eyebrow">OPERATIONS</p><h2>Assessment queue</h2>{assessments.length===0?<p className="muted">No assessments in your queue.</p>:assessments.map(a=><article className="item" key={a.id}><b>{a.donor}</b> <span className="badge">{a.status}</span>
    {a.offer_location&&<p>{a.offer_location}</p>}
    {a.cost_inr&&<p>{money(a.cost_inr)} assessment cost · {a.cost_allocated_at?'Allocated by donor':'Awaiting donor allocation'}</p>}
    {a.cost_reason&&<p>{a.cost_reason}</p>}
    {ops&&a.offer_status==='OPEN'&&!a.cost_allocated_at&&<MutationForm operation="requestAssessmentCost">
      <input type="hidden" name="request" value={a.request_id}/>
      <input type="hidden" name="assessment" value={a.id}/>
      <label>Assessment expenses (INR)<input name="cost" type="number" min="0.01" step="0.01" defaultValue={a.cost_inr||''} required/></label>
      <label>Expense breakdown<textarea name="reason" maxLength={500} defaultValue={a.cost_reason||''} required/></label>
      <button>Request assessment cost</button>
    </MutationForm>}
    {a.review_note&&<p>{a.review_note}</p>}{a.site&&<p>{a.site} · {a.proposed_scope} · {money(a.estimate_inr)}</p>}
    {a.lead_name&&<p>Team lead: {a.lead_name}</p>}
    {ops&&!a.lead_id&&['REQUESTED','RETURNED','IN_PROGRESS'].includes(a.status)&&<MutationForm operation="assignAssessment">
      <input type="hidden" name="assessment" value={a.id}/>
      <label>Team lead<select name="lead" required defaultValue=""><option value="" disabled>Select lead</option>{people.filter(x=>x.role==='TEAM_LEAD').map(x=><option key={x.user_id} value={x.user_id}>{x.name}</option>)}</select></label>
      <button>Assign assessment</button>
    </MutationForm>}
    {lead&&['IN_PROGRESS','RETURNED'].includes(a.status)&&<MutationForm operation="submitAssessment"><input type="hidden" name="assessment" value={a.id}/><label>Site<input name="site" defaultValue={a.site||''} required/></label><label>District<input name="district" defaultValue={a.district||''}/></label><label>State<input name="state" defaultValue={a.state||''}/></label><label>Sector<input name="vertical" defaultValue={a.vertical||''} required/></label><label>Site needs<textarea name="needs" defaultValue={a.needs||''} required/></label><label>Recommended deliverables<textarea name="scope" defaultValue={a.proposed_scope||''} required/></label><label>Planned start<input name="start" type="date" defaultValue={a.start_date||''} required/></label><label>Planned end<input name="end" type="date" defaultValue={a.end_date||''} required/></label><label>Estimated cost (INR)<input name="cost" type="number" min="0.01" step="0.01" defaultValue={a.estimate_inr||''} required/></label><label>Planned beneficiaries<input name="target" type="number" min="0" defaultValue={a.target_beneficiaries??''} required/></label><button>Submit assessment</button></MutationForm>}{ops&&a.status==='SUBMITTED'&&<MutationForm operation="approveAssessment"><input type="hidden" name="assessment" value={a.id}/><label>Return reason<input name="reason"/></label><div className="inline"><button name="decision" value="APPROVED">Approve into ready project</button><button name="decision" value="RETURNED" className="secondary">Return for revision</button></div></MutationForm>}</article>)}</section>)}
 {section==='proposals'&&(<section id="proposals" className="card"><h2>{donor?'Your proposals':'Proposal history'}</h2>{proposals.length===0?<p className="muted">No proposals match these filters.</p>:proposals.map(p=><article className="item" key={p.id}>
   <h3>{p.scope_snapshot.title}</h3>{!donor&&<p>{p.donor}</p>}
   <p>{donor?'Received':'Sent'} {date(p.created_at)}{p.decision_at&&' · Decision recorded '+date(p.decision_at)}</p>
   <p>{p.scope_snapshot.site} · {money(p.amount_inr)} · {proposalStatusLabels[p.status]??p.status}</p>
   <p>{p.scope_snapshot.scope}</p><p>Planned beneficiaries: {p.scope_snapshot.target??"Not specified"}</p>
   {donor&&p.status==='SENT'&&<MutationForm operation="decide" className="inline"><input type="hidden" name="proposal" value={p.id}/><button name="decision" value="ACCEPTED">Accept</button><button className="secondary" name="decision" value="DECLINED">Decline</button></MutationForm>}
 </article>)}</section>)}
 {section==='projects'&&<section className="card"><h2>Portfolio</h2>
  <ListFilters section="projects" query={search} status="" options={[]} label="Search by title, site, sector, or status" placeholder="Type title, site, sector, or status..."/>
  {ops&&<RecordFormDialog><InventoryFields/></RecordFormDialog>}
  {!visibleProjects.length&&<p className="muted">No projects match your search.</p>}
  <div className="grid projectsGrid">{visibleProjects.map(p=><article className="item" key={p.id}>
   <div className="itemTop"><b>{p.title}</b><span className="badge">{p.status}</span></div>
   <p>{p.vertical} · {p.site}</p><p>{p.scope}</p><p>Planned beneficiaries: {p.target_beneficiaries??'Not specified'}</p>
   <p><span className={'badge health-'+String(p.health.status).toLowerCase()}>{p.health.status}</span> {p.health.reason}</p>
   {!donor&&<p>{p.health.action} · {p.lead_name?`Project lead: ${p.lead_name}`:'Owner: Operations'}</p>}
   <div className="progress" role="progressbar" aria-label="Verified progress" aria-valuenow={Number(p.progress)}><span style={{width:p.progress+'%'}}/></div>
   <p>{p.progress}% verified {p.allocated_inr?' · '+money(p.allocated_inr)+' allocated':''}</p>
   {ops&&<p><PortalLink href={`/operations?section=delivery&match=${p.id}`}>Manage receiver and delivery</PortalLink></p>}
   {ops&&p.status==='ACTIVE'&&!p.lead_id&&<MutationForm operation="assignLead"><input type="hidden" name="project" value={p.id}/>
    <label>Project lead<select name="lead" required defaultValue=""><option value="" disabled>Select lead</option>
    {people.filter(x=>x.role==='TEAM_LEAD').map(x=><option key={x.user_id} value={x.user_id}>{x.name}</option>)}</select></label><button>Assign lead</button>
   </MutationForm>}
   {ops&&['DRAFT','READY'].includes(p.status)&&<RecordFormDialog
     triggerLabel="Edit project inventory"
     dialogTitle="Edit project inventory"
     submitLabel="Save inventory project"
     successText="Project inventory updated."
     triggerClassName="secondary projectEditTrigger"
     resetOnSuccess={false}
   ><InventoryFields project={p}/></RecordFormDialog>}
   {partnership&&p.owner_name&&<p>Relationship owner: {p.owner_name}</p>}
   {donor&&['ACTIVE','COMPLETED'].includes(p.status)&&<p><a href={'/summary/'+p.id}>Print current progress</a></p>}
   <ProjectPlan project={p.id} milestones={p.milestones} workers={people.filter(x=>x.role==='FIELD_WORKER')} editable={(lead||ops)&&p.status==='ACTIVE'} showTasks={!donor}/>
   {ops&&p.status==='ACTIVE'&&Number(p.progress)===100&&<MutationForm operation="completeProject"><input type="hidden" name="project" value={p.id}/><button>Complete project</button></MutationForm>}
   {projectEvidence.filter(e=>e.project_id===p.id).map(e=><p key={e.id}><a href={'/api/evidence/'+e.id}>{e.file_name}</a></p>)}
  </article>)}</div>
  {lastPage>1&&<nav className="paging" aria-label="Project pages">
    {projectPage>1&&<a href={'?section=projects&q='+encodeURIComponent(query)+'&page='+(projectPage-1)}>Previous</a>}
    <span>Page {projectPage} of {lastPage}</span>
    {projectPage<lastPage&&<a href={'?section=projects&q='+encodeURIComponent(query)+'&page='+(projectPage+1)}>Next</a>}
  </nav>}</section>}
 {section==='receivers'&&ops&&<ReceiverOrganizations/>}
 {section==='delivery'&&ops&&<ProjectDelivery id={match} page={currentPage} businessDate={businessDate}/>}
 {section==='reports'&&((isManager||exec)&&<section className="card"><p className="eyebrow">REPORTING</p><h2>Create report draft</h2><MutationForm operation="createReport" className="formgrid"><label>Active project<select name="project" required defaultValue=""><option value="" disabled>Select project</option>{projects.filter(p=>p.status==='ACTIVE'||p.status==='COMPLETED').map(p=><option value={p.id} key={p.id}>{p.title}</option>)}</select></label><label>Report type<select name="kind"><option>Monthly</option><option>Quarterly</option><option>Annual</option></select></label><label>Period start<input name="start" type="date" required/></label><label>Period end<input name="end" type="date" required/></label><label>Due date<input name="due" type="date"/></label><div className="inline"><button name="mode" value="DRAFT">Create draft</button><button name="mode" value="DUE" className="secondary">Schedule report</button></div></MutationForm></section>)}
 {section==='reports'&&(donor||partnership)&&<section className="card">
   <p className="eyebrow">REPORT LIBRARY</p><h2>Reports</h2>
   {reports.length===0?<p className="muted">No reports available.</p>:reports.map(r=>{
     const heading=<><b>{r.title} · {r.period_label}</b> <span className="badge">{r.status}</span></>;
     const details=<>
       {r.due_date&&<p>Due {r.due_date}{['DUE','DRAFT'].includes(r.status)&&r.due_date<businessDate?' · Overdue':''}</p>}
       {r.status==='PUBLISHED'&&<p><a className="reportLink" href={'/reports/'+r.id}>View printable report</a></p>}
       {r.status==='DRAFT'&&<p><a href={'/reports/'+r.id}>Preview draft</a></p>}
       {r.status==='DUE'&&<MutationForm operation="draftReport"><input type="hidden" name="report" value={r.id}/><button>Prepare draft</button></MutationForm>}
       {isManager&&r.status==='DRAFT'&&<MutationForm operation="publishReport"><input type="hidden" name="report" value={r.id}/><label>Delay explanation for the donor<textarea name="explanation" maxLength={2000}/></label><button>Publish report</button></MutationForm>}
     </>;
     return isManager
       ? <ExpandableCard key={r.id} heading={heading}>{details}</ExpandableCard>
       : <article className="item" key={r.id}>{heading}{details}</article>;
   })}
 </section>}
 {section==='tasks'&&(worker&&<section id="tasks" className="card"><p className="eyebrow">FIELD WORK</p><h2>My tasks</h2>{tasks.length===0?<p className="muted">No tasks assigned yet.</p>:tasks.map(t=><article className="item" key={t.id}><h3>{t.title}</h3><p>{t.project} · Due {date(t.due_on)} · {t.progress}% verified</p><p>{t.description}</p><p>{t.target_description}</p><details><summary>Update progress</summary><ProgressForm task={t.id} initialKey={crypto.randomUUID()}/></details></article>)}</section>)}
 {section==='reviews'&&((lead||ops)&&<section id="reviews" className="card"><p className="eyebrow">VERIFICATION</p><h2>Review queue</h2>{reviews.length===0?<p className="muted">No submissions waiting for review.</p>:reviews.map(u=><article className="item" key={u.id}><h3>{u.title} <span className="badge">{u.claimed_pct}% claimed</span></h3><p>{u.project} · {u.note}</p>{u.blocker&&<p>Blocker: {u.blocker}</p>}<div>{u.evidence.map((e:{id:string;name:string})=><a key={e.id} href={`/api/evidence/${e.id}`} target="_blank">View evidence </a>)}</div><MutationForm operation="review"><input type="hidden" name="update" value={u.id}/><label>Return reason (required when returning)<input name="reason"/></label><label className="check"><input type="checkbox" name="visible"/> Make approved evidence donor-visible</label><div className="inline"><button name="decision" value="APPROVED">Approve</button><button name="decision" value="RETURNED" className="secondary">Return</button></div></MutationForm></article>)}</section>)}
 {section==='donors'&&<section className="card">
   <h2 id="donorAccountsTitle">Donor accounts</h2>
   {isManager&&<RecordFormDialog operation="saveDonor" triggerLabel="Add donor account" dialogTitle="Add donor account"
     submitLabel="Save donor account" successText="Donor account added.">
     <DonorFields executives={executives}/>
   </RecordFormDialog>}
   {donors.length===0?<p className="muted">No donor accounts match these filters.</p>:
     <div className="donorTableScroll" tabIndex={0} role="region" aria-labelledby="donorAccountsTitle">
       <table className="donorAccountsTable" aria-labelledby="donorAccountsTitle">
         <thead><tr>
           <th scope="col">Organization</th><th scope="col">Contact name</th><th scope="col">Contact email</th>
           <th scope="col">Relationship owner</th>{isManager&&<th scope="col">Actions</th>}
         </tr></thead>
         <tbody>{donors.map(d=><tr key={d.id}>
           <th scope="row">{d.name}</th><td>{d.contact_name||'—'}</td><td>{d.contact_email||'—'}</td><td>{d.owner_name}</td>
           {isManager&&<td><RecordFormDialog operation="saveDonor" triggerLabel="Edit donor account" dialogTitle="Edit donor account"
             submitLabel="Save donor account" successText="Donor account updated." triggerClassName="secondary donorEditButton" resetOnSuccess={false}>
             <DonorFields executives={executives} donor={d}/>
           </RecordFormDialog></td>}
         </tr>)}</tbody>
       </table>
     </div>}
 </section>}
 {section==='team'&&isManager&&<section className="card"><h2>Partnerships team</h2>
   {!team.length&&<p className="muted">No active executives.</p>}
   {team.map(person=><ExpandableCard key={person.user_id} heading={<>
     <strong>{person.name}</strong>
     <span className="executiveAssignmentSummary">{person.accounts.length} donor accounts · {person.requests.length} open offers · {person.projects.filter(project=>project.status==='ACTIVE').length} active projects · {person.reports.length} open reports</span>
   </>}>
     <div className="executiveAssignments">
       <section><h3>Assigned donors</h3>
         {person.accounts.length?<ul>{person.accounts.map(name=><li key={name}>{name}</li>)}</ul>:<p>No assigned donors.</p>}
       </section>
       <section><h3>Assigned projects</h3>
         {person.projects.length?<ul>{person.projects.map((project,index)=><li key={index}>
           <strong>{project.title}</strong> · {project.donor} · {project.site} · {project.status==='READY'?'Ready for funding':project.status.toLowerCase()}
         </li>)}</ul>:<p>No assigned projects.</p>}
       </section>
       <section><h3>Open funding offers</h3>
         {person.requests.length?<ul>{person.requests.map((offer,index)=><li key={index}>
           {offer.donor}{offer.sector&&' · '+offer.sector} · {money(offer.budget)} offered
         </li>)}</ul>:<p>No open funding offers.</p>}
       </section>
       <section><h3>Open reports</h3>
         {person.reports.length?<ul>{person.reports.map((report,index)=><li key={index}>
           {report.title} · {report.period} · {report.status.toLowerCase()}
         </li>)}</ul>:<p>No open reports.</p>}
       </section>
     </div>
   </ExpandableCard>)}
 </section>}
 {section==='history'&&<section className="card"><h2>My submissions</h2>{!history.length&&<p>You have no submissions yet.</p>}
   {history.map(u=><article className="item" key={u.id}><h3>{u.title}</h3><p>{date(u.created_at)} · {u.claimed_pct}% claimed · {u.review_status}</p><p>{u.note}</p>{u.review_note&&<p>Review: {u.review_note}</p>}</article>)}</section>}
 {section==='workload'&&<section className="card"><h2>Team workload</h2>
  <BarComparisonCard
    eyebrow="CAPACITY"
    title="Assignments by team member"
    subtitle="Active projects (leads) and open tasks (field workers)"
    items={workload.map(person=>({
      label:String(person.name),
      value:person.role==='TEAM_LEAD'?Number(person.projects):Number(person.tasks),
      displayValue:person.role==='TEAM_LEAD'?`${person.projects} active project(s)`:`${person.tasks} open task(s)`,
      color:person.role==='TEAM_LEAD'?'var(--chart-indigo)':'var(--chart-teal)',
    }))}
  />
  {workload.map(person=><article className="item" key={person.user_id}><h3>{person.name}</h3>
    <p>{person.role==='TEAM_LEAD'?person.projects+' active projects':person.tasks+' open tasks'}</p></article>)}</section>}
 {section==='overview'&&!worker&&<section className="card"><h2>Portfolio health</h2><div className="healthSummary">
   {healthCounts.map(({status,count})=><div key={status}><span className={'badge health-'+status.toLowerCase()}>{status}</span><strong>{count}</strong></div>)}
   </div><PortfolioHealth counts={healthCounts}/>{!donor&&<><h3>Action queue</h3>{projects.filter(p=>['RED','AMBER'].includes(p.health.status)).sort((a,b)=>a.health.status===b.health.status?0:a.health.status==='RED'?-1:1).map(p=><article className="item" key={p.id}><b>{p.title}</b><p>{p.health.reason}</p><p>{p.health.action} · Owner: {p.lead_name||'Operations'}</p></article>)}
   {!projects.some(p=>['RED','AMBER'].includes(p.health.status))&&<p className="muted">No risks in your project portfolio.</p>}
   </>}</section>}
 {section==='profile'&&<section className="card"><p className="eyebrow">ACCOUNT</p><h2>Your profile</h2><p><strong>Name:</strong> {identity?.name}</p><p><strong>Email:</strong> {identity?.email}</p><p><strong>Role:</strong> {me.role.replaceAll('_',' ')}</p>{worker&&<div className="fieldProfileActions"><SignOutButton/></div>}</section>}
 {Object.hasOwn(countBySection,section)&&<ListPager section={section} query={search} status={appliedStatus} page={currentPage} count={countBySection[section]}
   filters={section==='requests'?Object.fromEntries(offerFilterFields.filter(filter=>filter.value).map(filter=>[filter.name,filter.value])):undefined}/>}
 </div></main></CollapsibleShell>
}

function DonorFields({executives,donor}:{executives:{user_id:string;name:string}[];donor?:{id:string;name:string;contact_name:string|null;contact_email:string|null;account_owner_id:string;owner_name:string}}) {
 const selectedOwner=executives.find(executive=>executive.user_id===donor?.account_owner_id)?.user_id ?? '';
 return <>
  <input name="donor" type="hidden" value={donor?.id||''}/>
  <label>Organization<input name="name" required defaultValue={donor?.name}/></label>
  <label>Contact name<input name="contact" defaultValue={donor?.contact_name||''}/></label>
  <label>Contact email<input name="email" type="email" defaultValue={donor?.contact_email||''}/></label>
  <label>Relationship owner<select name="owner" required defaultValue={selectedOwner}><option value="" disabled>Select executive</option>
    {executives.map(executive=><option key={executive.user_id} value={executive.user_id}>{executive.name}</option>)}</select></label>
 </>;
}

function InventoryFields({project}:{project?:{id:string;title:string;vertical:string;site:string;district:string|null;state:string|null;scope:string|null;target_beneficiaries:number|null;estimate_inr:string;status:string}}) {
 return <>
   <input type="hidden" name="project" value={project?.id||''}/>
   <label>Project title<input name="title" required defaultValue={project?.title}/></label>
   <label>Sector<input name="vertical" required defaultValue={project?.vertical}/></label>
   <label>Site<input name="site" required defaultValue={project?.site}/></label>
   <label>District<input name="district" defaultValue={project?.district||''}/></label>
   <label>State<input name="state" defaultValue={project?.state||''}/></label>
   <label>Scope<textarea name="scope" required defaultValue={project?.scope||''}/></label>
   <label>Beneficiary target<input name="target" min="0" required type="number" defaultValue={project?.target_beneficiaries??0}/></label>
   <label>Estimated cost (INR)<input name="estimate" min="0.01" step="0.01" required type="number" defaultValue={project?.estimate_inr}/></label>
   <label>Availability<select name="status" defaultValue={project?.status||'DRAFT'}><option value="DRAFT">Draft</option><option value="READY">Ready for funding</option></select></label>
 </>;
}
