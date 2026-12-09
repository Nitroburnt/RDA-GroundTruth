import { seedPortfolio } from './seed-portfolio';
import { loadEnvConfig } from '@next/env';
import { betterAuth } from 'better-auth';
import { Pool } from 'pg';
async function main(){
 loadEnvConfig(process.cwd());const db=new Pool({connectionString:process.env.DATABASE_URL});
 const seedAuth=betterAuth({database:db,emailAndPassword:{enabled:true,requireEmailVerification:false}});
 const people=[['manager','Partnership Manager','PARTNERSHIP_MANAGER'],['executive','Partnership Executive','PARTNERSHIP_EXEC'],['operations','Operations Manager','OPERATIONS_MANAGER'],['lead','Team Lead','TEAM_LEAD'],['worker','Field Worker','FIELD_WORKER'],['donor','Donor Representative','DONOR'],['donor2','Second Donor Representative','DONOR'],['donor3','Third Donor Representative','DONOR'],['donor4','Fourth Donor Representative','DONOR'],['lead2','Second Team Lead','TEAM_LEAD'],['worker2','Second Field Worker','FIELD_WORKER'],['executive2','Second Partnership Executive','PARTNERSHIP_EXEC']] as const;
 const ids:Record<string,string>={};
 try{
  for(const [key,name] of people){const email=`${key}@impactbridge.local`;let result=await db.query('SELECT id FROM "user" WHERE email=$1',[email]);if(!result.rowCount){await seedAuth.api.signUpEmail({body:{name,email,password:`ImpactDemo-${key}-2026!`}});result=await db.query('SELECT id FROM "user" WHERE email=$1',[email])}ids[key]=result.rows[0].id;}
  const c=await db.connect();try{await c.query('BEGIN');
   for(const name of ['Aster Foundation','Bluebird Giving','Cedar Community Trust','Dawn Impact Fund']) await c.query('INSERT INTO donors(name) VALUES($1) ON CONFLICT DO NOTHING',[name]);
   const ds=await c.query('SELECT id,name FROM donors WHERE name=ANY($1)',[['Aster Foundation','Bluebird Giving','Cedar Community Trust','Dawn Impact Fund']]);const donors=Object.fromEntries(ds.rows.map(x=>[x.name,x.id]));
   for(const [key,,role] of people) await c.query(`INSERT INTO profiles(user_id,role,donor_id) VALUES($1,$2,$3) ON CONFLICT(user_id) DO NOTHING`,[ids[key],role,role==='DONOR'?donors[({donor:'Aster Foundation',donor2:'Bluebird Giving',donor3:'Cedar Community Trust',donor4:'Dawn Impact Fund'} as Record<string,string>)[key]]:null]);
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
   await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
  console.log('Synthetic demo accounts and starter records seeded.');
 } finally {await db.end()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
