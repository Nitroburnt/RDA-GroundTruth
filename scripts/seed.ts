import { seedPortfolio } from './seed-portfolio';
import { loadEnvConfig } from '@next/env';
import { betterAuth } from 'better-auth';
import { Pool } from 'pg';
async function main(){
 loadEnvConfig(process.cwd());const db=new Pool({connectionString:process.env.DATABASE_URL});
 const seedAuth=betterAuth({database:db,emailAndPassword:{enabled:true,requireEmailVerification:false}});
 const people=[['manager','Partnerships Manager','PARTNERSHIP_MANAGER'],['executive','Executive 1','PARTNERSHIP_EXEC'],['operations','Operations Manager','OPERATIONS_MANAGER'],['lead','Project Lead 1','TEAM_LEAD'],['worker','Field Worker 1','FIELD_WORKER'],['donor','Donor Representative','DONOR'],['donor2','Second Donor Representative','DONOR'],['donor3','Third Donor Representative','DONOR'],['donor4','Fourth Donor Representative','DONOR'],['lead2','Project Lead 2','TEAM_LEAD'],['worker2','Field Worker 2','FIELD_WORKER'],['executive2','Executive 2','PARTNERSHIP_EXEC'],['executive3','Executive 3','PARTNERSHIP_EXEC'],['executive4','Executive 4','PARTNERSHIP_EXEC'],['executive5','Executive 5','PARTNERSHIP_EXEC'],['receiver','Clinic Representative','RECEIVER'],['receiver2','Learning Centre Representative','RECEIVER']] as const;
 const receiverOrganizations = {
   receiver:{id:'00000000-0000-4000-8000-000000000009',name:'Demo Community Clinic',location:'Pune'},
   receiver2:{id:'00000000-0000-4000-8000-00000000000a',name:'Demo Learning Centre',location:'Hyderabad'},
 };
 const ids:Record<string,string>={};
 try{
  for(const [key,name] of people){const email=`${key}@impactbridge.local`;let result=await db.query('SELECT id FROM "user" WHERE email=$1',[email]);if(!result.rowCount){await seedAuth.api.signUpEmail({body:{name,email,password:`ImpactDemo-${key}-2026!`}});result=await db.query('SELECT id FROM "user" WHERE email=$1',[email]);} else { await db.query('UPDATE "user" SET name=$1 WHERE id=$2 AND name<>$1',[name,result.rows[0].id]); } ids[key]=result.rows[0].id;}
  const c=await db.connect();try{await c.query('BEGIN');
   for(const name of ['Aster Foundation','Bluebird Giving','Cedar Community Trust','Dawn Impact Fund']) await c.query('INSERT INTO donors(name) VALUES($1) ON CONFLICT DO NOTHING',[name]);
   const ds=await c.query('SELECT id,name FROM donors WHERE name=ANY($1)',[['Aster Foundation','Bluebird Giving','Cedar Community Trust','Dawn Impact Fund']]);const donors=Object.fromEntries(ds.rows.map(x=>[x.name,x.id]));
   for (const organization of Object.values(receiverOrganizations)) await c.query(`INSERT INTO receiver_organizations(id,name,organization_type,location) VALUES($1,$2,'INSTITUTION',$3) ON CONFLICT(id) DO NOTHING`,[organization.id,organization.name,organization.location]);
   for(const [key,,role] of people) await c.query(`INSERT INTO profiles(user_id,role,donor_id,receiver_id) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO NOTHING`,[ids[key],role,role==='DONOR'?donors[({donor:'Aster Foundation',donor2:'Bluebird Giving',donor3:'Cedar Community Trust',donor4:'Dawn Impact Fund'} as Record<string,string>)[key]]:null,
     role==='RECEIVER'?receiverOrganizations[key].id:null]);
   await c.query(`UPDATE profiles SET supervisor_id=$1 WHERE user_id=$2 AND supervisor_id IS NULL`,[ids.lead,ids.worker]);
   await c.query(`UPDATE profiles SET supervisor_id=$1 WHERE user_id=$2 AND supervisor_id IS NULL`,[ids.lead2,ids.worker2]);
   await c.query(`UPDATE donors SET account_owner_id=$1 WHERE name=ANY($2) AND account_owner_id IS NULL`,[ids.executive,['Aster Foundation','Bluebird Giving']]);
   await c.query(`INSERT INTO funding_requests(id,donor_id,partnership_owner_id,budget_inr,preferred_vertical,preferred_location,created_by) VALUES('00000000-0000-4000-8000-000000000001',$1,$2,1000000,'Education','Hyderabad',$2) ON CONFLICT(id) DO NOTHING`,[donors['Aster Foundation'],ids.executive]);
   await c.query(`INSERT INTO projects(title,vertical,site,scope,target_beneficiaries,estimate_inr,status,source_key,partnership_owner_id) VALUES('Learning spaces initiative','Education','Hyderabad','Equip and support community learning spaces',250,600000,'READY','demo-ready-1',$1) ON CONFLICT(source_key) DO NOTHING`,[ids.executive]);
   await c.query(`INSERT INTO funding_requests(id,donor_id,partnership_owner_id,budget_inr,preferred_vertical,preferred_location,created_by) VALUES('00000000-0000-4000-8000-000000000002',$1,$2,900000,'Healthcare','Pune',$2) ON CONFLICT(id) DO NOTHING`,[donors['Bluebird Giving'],ids.executive]);
   await c.query(`INSERT INTO projects(id,title,vertical,site,scope,target_beneficiaries,estimate_inr,allocated_inr,donor_id,request_id,partnership_owner_id,lead_id,status,source_key) VALUES('00000000-0000-4000-8000-000000000003','Community health outreach','Healthcare','Pune','Provide community health awareness and screening support',400,500000,500000,$1,'00000000-0000-4000-8000-000000000002',$2,$3,'ACTIVE','demo-active-1') ON CONFLICT(id) DO NOTHING`,[donors['Bluebird Giving'],ids.executive,ids.lead]);
   await c.query(`INSERT INTO proposals(id,request_id,project_id,amount_inr,scope_snapshot,sent_by,status,decision_by,decision_at) VALUES('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',500000,'{"title":"Community health outreach","site":"Pune"}',$1,'ACCEPTED',$2,now()) ON CONFLICT(id) DO NOTHING`,[ids.executive,ids.donor2]);
   await c.query(`INSERT INTO milestones(id,project_id,title,due_on) VALUES('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000003','Community outreach',CURRENT_DATE+14) ON CONFLICT(id) DO NOTHING`);
   await c.query(`INSERT INTO tasks(id,milestone_id,title,assignee_id,due_on,status) VALUES('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000005','Conduct awareness sessions',$1,CURRENT_DATE+7,'IN_PROGRESS') ON CONFLICT(id) DO NOTHING`,[ids.worker]);
   await c.query(`INSERT INTO progress_updates(id,task_id,submitted_by,claimed_pct,note,review_status,reviewed_by,reviewed_at,client_key) VALUES('00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000006',$1,35,'Synthetic demonstration update','APPROVED',$2,now(),'00000000-0000-4000-8000-000000000008') ON CONFLICT(id) DO NOTHING`,[ids.worker,ids.lead]);
   await seedPortfolio(c,ids,donors);
   for (const delivery of [
     {project:'demo-active-1',receiver:receiverOrganizations.receiver.id,id:'00000000-0000-4000-8000-00000000000b',description:'Screening supplies and outreach sessions',spent:'12500.50',minutes:1470},
     {project:'demo-portfolio-0',receiver:receiverOrganizations.receiver2.id,id:'00000000-0000-4000-8000-00000000000c',description:'Learning materials and facilitator time',spent:'6300.25',minutes:615},
   ]) {
     await c.query(`UPDATE projects SET receiver_id=$1 WHERE source_key=$2 AND receiver_id IS NULL`,[delivery.receiver,delivery.project]);
     await c.query(`INSERT INTO project_delivery_entries(id,project_id,entry_on,description,spent_inr,work_minutes,recorded_by)
       SELECT $1,p.id,CURRENT_DATE-2,$2,$3,$4,$5 FROM projects p WHERE p.source_key=$6 AND p.receiver_id=$7
       ON CONFLICT(id) DO NOTHING`,[delivery.id,delivery.description,delivery.spent,delivery.minutes,ids.operations,delivery.project,delivery.receiver]);
   }
   await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
  console.log('Synthetic demo accounts and starter records seeded.');
 } finally {await db.end()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
