import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { PoolClient } from 'pg';
import { reportSnapshot } from '../src/services/reporting';

const seedId = (value:number) => '1b1d0000-0000-4000-8000-'+String(value).padStart(12,'0');
const original = (value:number) => '00000000-0000-4000-8000-'+String(value).padStart(12,'0');
const verticals = ['Education','Healthcare','Skill Development','Environment','Rural Development'];
const specifications = [
  ['School reading circles','Education','Hyderabad'],
  ['Women’s skills lab','Skill Development','Pune'],
  ['Watershed restoration','Environment','Nashik'],
  ['Village water access','Rural Development','Nagpur'],
  ['Primary care access','Healthcare','Pune'],
  ['School resource corners','Education','Hyderabad'],
  ['Mobile wellness camps','Healthcare','Pune'],
  ['Solar skills workshops','Skill Development','Pune'],
  ['Community tree nursery','Environment','Nashik'],
  ['Water literacy programme','Rural Development','Nagpur'],
  ['Digital tutoring hubs','Education','Hyderabad'],
  ['Community health kits','Healthcare','Pune'],
  ['Youth apprenticeship hub','Skill Development','Pune'],
  ['Wetland stewardship','Environment','Nashik'],
  ['Village access study','Rural Development','Nagpur'],
  ['Family reading initiative','Education','Hyderabad'],
] as const;

const deliveryTasks = [
  ['Prepare site checklist','Add the date of the site check and mark any items still outstanding.'],
  ['Verify site readiness','Confirm which spaces are ready to use and list any remaining access issues.'],
  ['Coordinate delivery','Confirm the delivery date and list any materials that have yet to arrive.'],
  ['Record participation','Reconcile the participant total with the attendance register.'],
  ['Collect feedback','Summarize the feedback received and identify one change for the next session.'],
  ['Check closing deliverables','List the items handed over and flag anything still awaiting sign-off.'],
] as const;

export async function seedPortfolio(client:PoolClient, ids:Record<string,string>, donors:Record<string,string>) {
  const owner = [ids.executive,ids.executive,ids.executive2,ids.executive2];
  const companies = [donors.donor,donors.donor2,donors.donor3,donors.donor4];
  for (let offset=0;offset<4;offset++) {
    await client.query(`INSERT INTO funding_requests(id,donor_id,budget_inr,preferred_vertical,preferred_location,notes,created_by,created_at)
      VALUES($1,$2,2200000,$4,$5,'Synthetic planning scenario',$3,now()-interval '90 days') ON CONFLICT(id) DO NOTHING`,
      [seedId(10+offset),companies[offset],owner[offset],verticals[offset+1],['Pune','Pune','Nashik','Nagpur'][offset]]);
  }
  for (let offset=0;offset<3;offset++) {
    await client.query(`INSERT INTO assessments(id,request_id,lead_id,needs,status,created_at)
      VALUES($1,$2,$3,$4,$5,now()-interval '3 days') ON CONFLICT(id) DO NOTHING`,
      [seedId(30+offset),seedId(11+offset),offset?ids.lead2:null,'Synthetic assessment: consult the site and record proposed deliverables.',offset?'IN_PROGRESS':'REQUESTED']);
  }

  const targets:{task:string;worker:string;lead:string;complete:boolean;blocker:string|null;reviewNote:string}[]=[];
  const fundedProjects=[original(3)];
  const allocations = [original(1),seedId(11),seedId(12),seedId(13),original(2)];
  const fundedCompany = [0,1,2,3,1];
  for (let index=0;index<specifications.length;index++) {
    const [title,vertical,site] = specifications[index];
    const funded = index<5;
    const completed = index===4;
    const company = fundedCompany[index];
    const lead = index%2===0?ids.lead:ids.lead2;
    const worker = index%2===0?ids.worker:ids.worker2;
    const project = seedId(100+index);
    const budget = index===0?150000:120000+index*24000;
    await client.query(`INSERT INTO projects(id,title,vertical,site,scope,target_beneficiaries,estimate_inr,allocated_inr,
       donor_id,request_id,lead_id,start_on,due_on,status,source_key,created_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,CURRENT_DATE-75,CURRENT_DATE+$12::int,$13,$14,now()-interval '80 days')
       ON CONFLICT(id) DO NOTHING`,[project,title,vertical,site,'Demonstration: deliver and verify the site plan for '+title.toLowerCase()+'.',
      90+index*15,budget,funded?budget:null,funded?companies[company]:null,funded?allocations[index]:null,
      funded?lead:null,completed?-5:30,index<4?'ACTIVE':completed?'COMPLETED':index<13?'READY':'DRAFT','demo-portfolio-'+index]);
    if (funded) {
      fundedProjects.push(project);
      await client.query(`INSERT INTO proposals(id,request_id,project_id,amount_inr,scope_snapshot,sent_by,status,decision_by,decision_at,created_at)
        SELECT $1,p.request_id,p.id,p.allocated_inr,jsonb_build_object('title',p.title,'site',p.site,'scope',p.scope,'target',p.target_beneficiaries),
        $4,'ACCEPTED',$3,now()-interval '76 days',now()-interval '79 days' FROM projects p WHERE p.id=$2
        ON CONFLICT(id) DO NOTHING`,[seedId(200+index),project,[ids.donor,ids.donor2,ids.donor3,ids.donor4][company],owner[company]]);
    }
    for (let stage=0;stage<3;stage++) {
      const slot=index*3+stage;
      const milestone=seedId(300+slot);
      const due = completed?-10+stage:index===0?-7+stage:index===1?3+stage:17+stage*7;
      await client.query(`INSERT INTO milestones(id,project_id,title,description,weight,start_on,due_on,sort_order,created_at)
        VALUES($1,$2,$3,$4,$5,CURRENT_DATE-72,CURRENT_DATE+$6::int,$7,now()-interval '73 days') ON CONFLICT(id) DO NOTHING`,
        [milestone,project,['Site setup','Delivery','Handover and checks'][stage],'Synthetic MoU deliverable.',stage===1?2:1,due,stage]);
      for(let unit=0;unit<2;unit++) {
        const task = seedId(500+slot*2+unit);
        const [taskTitle,reviewNote]=deliveryTasks[stage*2+unit];
        await seedTask(client,task,milestone,taskTitle,
          funded?worker:null,due,completed?'COMPLETED':funded?'IN_PROGRESS':'NOT_STARTED');
        if(funded) targets.push({task,worker,lead,complete:completed,reviewNote,blocker:index===0&&stage===1&&unit===0?'Awaiting site confirmation.':null});
      }
    }
  }
  for (let index=0;index<5;index++) {
    const milestone=seedId(360+index);
    await client.query(`INSERT INTO milestones(id,project_id,title,description,due_on,sort_order,created_at)
      VALUES($1,$2,$3,'Synthetic outreach deliverable',CURRENT_DATE+$4::int,$5,now()-interval '20 days') ON CONFLICT(id) DO NOTHING`,
      [milestone,original(3),'Outreach follow-up '+(index+1),21+index,index+1]);
    for(let unit=0;unit<2;unit++) {
      const task=seedId(610+index*2+unit);
      await seedTask(client,task,milestone,unit?'Verify attendance summaries':'Prepare session resources',ids.worker,18+index,'IN_PROGRESS');
      const reviewNote=unit
        ? 'Check the attendance total for outreach session '+(index+1)+' against the sign-in sheet.'
        : 'List the resources ready for outreach session '+(index+1)+' and flag any missing supplies.';
      targets.push({task,worker:ids.worker,lead:ids.lead,complete:false,blocker:null,reviewNote});
    }
  }
  await seedTask(client,seedId(622),original(5),'Prepare the outreach checklist',ids.worker,7,'IN_PROGRESS');
  targets.push({task:seedId(622),worker:ids.worker,lead:ids.lead,complete:false,blocker:null,
    reviewNote:'Confirm the outreach venue and record who will bring the screening supplies.'});
  const ranked = [...targets.filter(task=>task.complete),...targets.filter(task=>!task.complete)];

  const evidenceDirectory=process.env.LOCAL_EVIDENCE_DIR||'./storage/evidence';
  await mkdir(evidenceDirectory,{recursive:true});
  for (let index=0;index<ranked.length;index++) {
    const entry=ranked[index];
    const update=seedId(800+index);
    const pct=entry.complete?100:25+(index%5)*10;
    await client.query(`INSERT INTO progress_updates(id,task_id,submitted_by,claimed_pct,note,blocker,review_status,reviewed_by,reviewed_at,client_key,created_at)
      VALUES($1,$2,$3,$4,'Synthetic demonstration observation',$5,'APPROVED',$6,now()-interval '6 days',$7,now()-interval '7 days')
      ON CONFLICT(id) DO NOTHING`,[update,entry.task,entry.worker,pct,entry.blocker,entry.lead,seedId(1000+index)]);
    if(entry.blocker) await client.query("UPDATE tasks SET blocker=$1,status='BLOCKED' WHERE id=$2 AND updated_at=created_at AND blocker IS NULL",[entry.blocker,entry.task]);
    if(index<25) {
      const key=seedId(1400+index);
      const number=String(index+1).padStart(2,'0');
      const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#102f32"/><rect x="32" y="32" width="576" height="296" rx="18" fill="#164b4b"/><circle cx="530" cy="105" r="34" fill="#5eead4"/><text x="70" y="165" fill="#fff" font-family="sans-serif" font-size="34">DEMONSTRATION EVIDENCE</text><text x="70" y="220" fill="#c2f1eb" font-family="sans-serif" font-size="22">Synthetic fixture '+number+' · No real site or person</text></svg>');
      const bytes=await sharp(svg).png().toBuffer();
      await writeFile(path.join(evidenceDirectory,key),bytes,{flag:'wx'}).catch(error=>{if(error.code!=='EEXIST')throw error});
      await client.query(`INSERT INTO evidence(id,update_id,storage_key,file_name,mime_type,size_bytes,donor_visible,created_at)
        VALUES($1,$2,$3,$4,'image/png',$5,$6,now()-interval '7 days') ON CONFLICT(id) DO NOTHING`,
        [seedId(1500+index),update,key,'Demonstration-evidence-'+number+'.png',bytes.length,index%3!==1]);
    }
  }
  for(let index=0;index<69-ranked.length;index++){
    const entry=ranked[6+index];
    const pending=index%3!==0 && !(index>=18&&index<=23);
    const update=seedId(900+index);
    const clientKey=seedId(1100+index);
    await client.query(`INSERT INTO progress_updates(id,task_id,submitted_by,claimed_pct,note,review_status,reviewed_by,
      reviewed_at,review_note,client_key,created_at)
      VALUES($1,$2,$3,80,'Synthetic follow-up observation',$4,$5,$6,$7,$8,now()-interval '3 days')
      ON CONFLICT DO NOTHING`,[update,entry.task,entry.worker,pending?'PENDING':'RETURNED',pending?null:entry.lead,
      pending?null:new Date(Date.now()-86400000),pending?null:entry.reviewNote,clientKey]);
    if(!pending){
      await client.query(`UPDATE progress_updates SET review_note=$1
        WHERE id=$2 AND client_key=$3 AND review_status='RETURNED'
          AND review_note='Please include the site checklist.'`,[entry.reviewNote,update,clientKey]);
    }
  }
  for(const [index,request,project] of [[0,seedId(12),seedId(108)],[1,seedId(13),seedId(109)]] as const){
    await client.query(`INSERT INTO proposals(id,request_id,project_id,amount_inr,scope_snapshot,sent_by)
      SELECT $1,$2,p.id,p.estimate_inr,jsonb_build_object('title',p.title,'site',p.site,'scope',p.scope,'target',p.target_beneficiaries),$4
      FROM projects p WHERE p.id=$3 AND p.status='READY'
      ON CONFLICT(id) DO NOTHING`,[seedId(250+index),request,project,ids.executive2]);
  }

  for(let index=0;index<20;index++){
    const report=seedId(1600+index);
    const status=index%4===0?'DUE':'DRAFT';
    const project=fundedProjects[index%fundedProjects.length];
    const inserted=await client.query(`INSERT INTO reports(id,project_id,period_label,period_start,period_end,due_on,status,created_by,source_key)
      VALUES($1,$2,$3,CURRENT_DATE-35,CURRENT_DATE-1,CURRENT_DATE+$4::int,$5,$6,$7) ON CONFLICT(id) DO NOTHING`,
      [report,project,['Monthly','Quarterly','Annual'][index%3]+' demo period '+(index+1),index%4===0?-1:7,status,ids.executive,'demo-report-'+index]);
    if(inserted.rowCount && index%4===1){
      const snapshot=await reportSnapshot(client,report,'Demo note: check site availability before the next visit.',ids.manager);
      await client.query(`UPDATE reports SET status='PUBLISHED',snapshot=$1,published_by=$2,published_at=$4 WHERE id=$3`,[JSON.stringify(snapshot),ids.manager,report,snapshot?.publishedAt]);
    }
  }
}

async function seedTask(client:PoolClient,id:string,milestone:string,title:string,worker:string|null,due:number,status:string){
  await client.query(`INSERT INTO tasks(id,milestone_id,title,description,target_description,assignee_id,start_on,due_on,status,created_at,updated_at)
    VALUES($1,$2,$3,'Demonstration task instructions','Record the verified site outcome.',$4,CURRENT_DATE-65,CURRENT_DATE+$5::int,$6,now()-interval '70 days',now()-interval '70 days')
    ON CONFLICT(id) DO NOTHING`,[id,milestone,title,worker,due,status]);
}
