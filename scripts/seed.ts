import { seedPortfolio } from './seed-portfolio';
import { loadEnvConfig } from '@next/env';
import { betterAuth } from 'better-auth';
import { hashPassword } from 'better-auth/crypto';
import { Pool } from 'pg';

async function updateDemoSignIns(db:Pool,password:string,rotatePasswords:boolean) {
 const client=await db.connect();
 try {
  await client.query('BEGIN');
  await client.query(`UPDATE "user" SET email=split_part(email,'@',1)||'@groundtruth.local',"updatedAt"=now()
    WHERE split_part(lower(email),'@',2)='impactbridge.local'`);
  if(rotatePasswords){
   const {rows}=await client.query<{id:string}>(`SELECT a.id FROM account a JOIN "user" u ON u.id=a."userId"
     WHERE a."providerId"='credential' AND split_part(lower(u.email),'@',2)='groundtruth.local'
     ORDER BY a.id FOR UPDATE OF a`);
   for(const account of rows){
    await client.query('UPDATE account SET password=$1,"updatedAt"=now() WHERE id=$2',[await hashPassword(password),account.id]);
   }
  }
  await client.query('COMMIT');
 }catch(error){
  await client.query('ROLLBACK');
  throw error;
 }finally{
  client.release();
 }
}

async function main(){
 loadEnvConfig(process.cwd());
 const password=process.env.GROUNDTRUTH_DEMO_PASSWORD;
 if(!password||password.length<8||password.length>128){
  throw new Error('Set GROUNDTRUTH_DEMO_PASSWORD in .env.local to a password of 8–128 characters.');
 }
 const db=new Pool({connectionString:process.env.DATABASE_URL});
 const seedAuth=betterAuth({database:db,emailAndPassword:{enabled:true,requireEmailVerification:false}});
 const people=[['manager','Partnership Manager','PARTNERSHIP_MANAGER'],['executive','Executive 1','PARTNERSHIP_EXEC'],['operations','Operations Manager','OPERATIONS_MANAGER'],['lead','Team Lead 1','TEAM_LEAD'],['worker','Worker 1','FIELD_WORKER'],['donor','Donor Representative','DONOR'],['donor2','Second Donor Representative','DONOR'],['donor3','Third Donor Representative','DONOR'],['donor4','Fourth Donor Representative','DONOR'],['lead2','Team Lead 2','TEAM_LEAD'],['worker2','Worker 2','FIELD_WORKER'],['executive2','Executive 2','PARTNERSHIP_EXEC'],['receiver','Clinic Representative','RECEIVER'],['receiver2','Learning Centre Representative','RECEIVER']] as const;
 const receiverOrganizations = {
   receiver:{id:'00000000-0000-4000-8000-000000000009',name:'Demo Community Clinic',location:'Pune'},
   receiver2:{id:'00000000-0000-4000-8000-00000000000a',name:'Demo Learning Centre',location:'Hyderabad'},
 };
 const legacyDisplayNames:Partial<Record<string,string>>={
   executive:'Partnership Executive',executive2:'Second Partnership Executive',
   lead:'Team Lead',lead2:'Second Team Lead',
   worker:'Field Worker',worker2:'Second Field Worker',
 };
 const ids:Record<string,string>={};
 try{
  await updateDemoSignIns(db,password,process.argv.includes('--rotate-passwords'));
  for(const [key,name] of people){
   const email=`${key}@groundtruth.local`;
   const existing=await db.query<{id:string}>('SELECT id FROM "user" WHERE email=$1',[email]);
   ids[key]=existing.rows[0]?.id ?? (await seedAuth.api.signUpEmail({body:{name,email,password}})).user.id;
  }
  const c=await db.connect();try{await c.query('BEGIN');
   for (const organization of Object.values(receiverOrganizations)) await c.query(`INSERT INTO receiver_organizations(id,name,organization_type,location) VALUES($1,$2,'INSTITUTION',$3) ON CONFLICT(id) DO NOTHING`,[organization.id,organization.name,organization.location]);
   for(const [key,name,role] of people){
    if(role==='DONOR')continue;
    await c.query(`INSERT INTO profiles(user_id,role,receiver_id) VALUES($1,$2,$3) ON CONFLICT(user_id) DO NOTHING`,[ids[key],role,role==='RECEIVER'?receiverOrganizations[key].id:null]);
    const legacyName=legacyDisplayNames[key];
    if(legacyName){
     await c.query(`UPDATE "user" u SET name=$1,"updatedAt"=now() FROM profiles p
       WHERE u.id=$2 AND u.name=$3 AND p.user_id=u.id AND p.role=$4`,[name,ids[key],legacyName,role]);
    }
   }
   const donorAccounts=[
    ['donor','AMD','Aster Foundation',ids.executive],
    ['donor2','Lloyds','Bluebird Giving',ids.executive],
    ['donor3','DELL','Cedar Community Trust',ids.executive2],
    ['donor4','Oracle','Dawn Impact Fund',ids.executive2],
   ] as const;
   const donors:Record<string,string>={};
   for(const [key,name,legacyName,owner] of donorAccounts){
    const user=ids[key];
    const existing=(await c.query("SELECT donor_id FROM profiles WHERE user_id=$1 AND role='DONOR'",[user])).rows[0];
    if(existing){
     await c.query('UPDATE donors SET name=$1,updated_at=now() WHERE id=$2 AND name=$3',[name,existing.donor_id,legacyName]);
     donors[key]=existing.donor_id;
     continue;
    }
    await c.query('INSERT INTO donors(name,account_owner_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[name,owner]);
    donors[key]=(await c.query('SELECT id FROM donors WHERE name=$1',[name])).rows[0].id;
    await c.query(`INSERT INTO profiles(user_id,role,donor_id) VALUES($1,'DONOR',$2) ON CONFLICT(user_id) DO NOTHING`,[user,donors[key]]);
   }
   await c.query(`UPDATE profiles SET supervisor_id=$1 WHERE user_id=$2 AND supervisor_id IS NULL`,[ids.lead,ids.worker]);
   await c.query(`UPDATE profiles SET supervisor_id=$1 WHERE user_id=$2 AND supervisor_id IS NULL`,[ids.lead2,ids.worker2]);
   await c.query(`INSERT INTO funding_requests(id,donor_id,budget_inr,preferred_vertical,preferred_location,created_by) VALUES('00000000-0000-4000-8000-000000000001',$1,1000000,'Education','Hyderabad',$2) ON CONFLICT(id) DO NOTHING`,[donors.donor,ids.executive]);
   await c.query(`INSERT INTO projects(title,vertical,site,scope,target_beneficiaries,estimate_inr,status,source_key) VALUES('Learning spaces initiative','Education','Hyderabad','Equip and support community learning spaces',250,600000,'READY','demo-ready-1') ON CONFLICT(source_key) DO NOTHING`);
   await c.query(`INSERT INTO funding_requests(id,donor_id,budget_inr,preferred_vertical,preferred_location,created_by) VALUES('00000000-0000-4000-8000-000000000002',$1,900000,'Healthcare','Pune',$2) ON CONFLICT(id) DO NOTHING`,[donors.donor2,ids.executive]);
   await c.query(`INSERT INTO projects(id,title,vertical,site,scope,target_beneficiaries,estimate_inr,allocated_inr,donor_id,request_id,lead_id,status,source_key) VALUES('00000000-0000-4000-8000-000000000003','Community health outreach','Healthcare','Pune','Provide community health awareness and screening support',400,500000,500000,$1,'00000000-0000-4000-8000-000000000002',$2,'ACTIVE','demo-active-1') ON CONFLICT(id) DO NOTHING`,[donors.donor2,ids.lead]);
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
