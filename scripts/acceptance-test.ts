import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { loadEnvConfig } from '@next/env';
import { Pool } from 'pg';
import { hashPassword } from 'better-auth/crypto';
import sharp from 'sharp';

const port = Number(process.env.IMPACTBRIDGE_TEST_PORT || 3212);
const origin = 'http://127.0.0.1:'+port;
type Session = { cookie:string; portal:string; id:string };
type Field = string|File;

function cookieHeader(response:Response) {
  return response.headers.getSetCookie().map(cookie=>cookie.split(';')[0]).join('; ');
}

function attribute(tag:string, name:string) {
  return tag.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'))?.[1]
    .replaceAll('&quot;','"').replaceAll('&#x27;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
}

async function page(route:string, session?:Session) {
  const response = await fetch(origin+route,{headers:session?{cookie:session.cookie}:{},redirect:'manual'});
  return {status:response.status, html:await response.text(), location:response.headers.get('location'),cacheControl:response.headers.get('cache-control')};
}

async function action(session:Session, route:string, selector:(form:string)=>boolean, fields:Record<string,Field>) {
  const initial = await page(route,session);
  assert.equal(initial.status,200,route);
  const form = [...initial.html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map(match=>match[0]).find(selector);
  assert.ok(form, 'Expected an action form at '+route);
  const body = new FormData();
  for (const [input] of form.matchAll(/<input\b[^>]*>/g)) {
    const name = attribute(input,'name');
    if (name?.startsWith('$ACTION_')) body.append(name,attribute(input,'value')??'');
    else if(name && attribute(input,'type')==='hidden') body.append(name,attribute(input,'value')??'');
  }
  const endpoint=attribute(form.slice(0,form.indexOf('>')+1),'action');
  assert.ok(endpoint?.startsWith('/api/workflow/'));
  for (const [key,value] of Object.entries(fields)) body.set(key,value);
  const response = await fetch(origin+endpoint,{method:'POST',headers:{origin,cookie:session.cookie},body,redirect:'manual',signal:AbortSignal.timeout(20000)});
  return {status:response.status,html:await response.text()};
}

const button = (label:string) => (form:string)=>form.includes('>'+label+'</button>');
const recordButton = (label:string, id:string) => (form:string)=>button(label)(form)&&form.includes('value="'+id+'"');

async function script(name:string,env:NodeJS.ProcessEnv,args:string[] = []) {
  const child=spawn(process.execPath,['--import','tsx','scripts/'+name+'.ts',...args],{env,stdio:'inherit',windowsHide:true});
  const [status]=await once(child,'exit');
  assert.equal(status,0,name);
}

async function run() {
  loadEnvConfig(process.cwd());
  const parent = new Pool({connectionString:process.env.DATABASE_URL});
  const schema='ib_test_'+randomUUID().replaceAll('-','');
  const storage=await mkdtemp(path.join(tmpdir(),'impactbridge-acceptance-'));
  const url=new URL(process.env.DATABASE_URL!);
  url.searchParams.set('options','-c search_path='+schema);
  const demoPassword=randomUUID();
  const env={...process.env,DATABASE_URL:url.toString(),BETTER_AUTH_URL:origin,LOCAL_EVIDENCE_DIR:storage,GROUNDTRUTH_DEMO_PASSWORD:demoPassword};
  const db=new Pool({connectionString:url.toString()});
  let web:ChildProcess|undefined;
  let logs='';
  try {
    await parent.query('CREATE SCHEMA '+schema);
    await script('auth-migrate',env);
    await script('migrate',env);
    await script('seed',env);
    const legacyId=(await db.query(`UPDATE "user" SET email='manager@impactbridge.local'
      WHERE email='manager@groundtruth.local' RETURNING id`)).rows[0].id;
    await db.query(`UPDATE account SET password=$1 WHERE "userId"=$2 AND "providerId"='credential'`,
      [await hashPassword(randomUUID()),legacyId]);
    await script('seed',env,['--rotate-passwords']);
    assert.deepEqual((await db.query('SELECT id,email FROM "user" WHERE id=$1',[legacyId])).rows,
      [{id:legacyId,email:'manager@groundtruth.local'}]);
    await script('seed',env);
    await db.query(`INSERT INTO geographic_places(id,name,search_text,country_code,country,region,district,feature,population) VALUES
      (1264527,'Chennai','Chennai Madras Tamil Nadu India','IN','India','Tamil Nadu','Chennai district','P.PPLA',4000000),
      (1269515,'Jaipur','Jaipur Rajasthan India','IN','India','Rajasthan','Jaipur district','P.PPLA',3000000),
      (1255053,'Tamil Nadu','Tamil Nadu India','IN','India','Tamil Nadu',NULL,'A.ADM1',70000000),
      (90000001,'Rampur','Rampur Sitapur Uttar Pradesh India','IN','India','Uttar Pradesh','Sitapur','P.PPL',300),
      (90000002,'Rampur','Rampur Patna Bihar India','IN','India','Bihar','Patna','P.PPL',400)`);
    const expected={profiles:14,receiver_organizations:2,project_delivery_entries:2,donors:4,funding_requests:6,assessments:3,projects:18,proposals:8,milestones:54,tasks:108,progress_updates:70,evidence:25,reports:20};
    for(const [table,total] of Object.entries(expected)){
      const count=await db.query('SELECT count(*)::int AS total FROM '+table);
      assert.equal(count.rows[0].total,total,table);
    }
    const start=async()=>{
      web=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
      web.stdout?.on('data',chunk=>logs=(logs+String(chunk)).slice(-6000));
      web.stderr?.on('data',chunk=>logs=(logs+String(chunk)).slice(-6000));
      for(let attempt=0;attempt<40;attempt++){
        if(web.exitCode!==null) throw new Error('The test app exited during startup.');
        if(await fetch(origin+'/login').then(result=>result.ok).catch(()=>false))return;
        await delay(250);
      }
      throw new Error('The test app did not start.');
    };
    await start();
    const one=async(sql:string,params:unknown[]=[])=>{
      const result=await db.query(sql,params);
      assert.equal(result.rowCount,1,sql);
      return result.rows[0];
    };
    const signIn=async(name:string,portal:string):Promise<Session>=>{
      const email=name+'@groundtruth.local';
      const attempt=()=>fetch(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin,'content-type':'application/json'},
        body:JSON.stringify({email,password:demoPassword})});
      let response=await attempt();
      if(response.status===429){
        const retry=Number(response.headers.get('x-retry-after'));
        await delay((retry>0?retry:10)*1000+250);
        response=await attempt();
      }
      assert.equal(response.status,200,name);
      const user=await one('SELECT id FROM "user" WHERE email=$1',[email]);
      const session={cookie:cookieHeader(response),portal,id:user.id};
      assert.equal((await page('/workspace',session)).location,'/'+portal);
      assert.equal((await page('/'+portal+'?section=profile',session)).status,200);
      return session;
    };
    const manager=await signIn('manager','partnerships');
    const executive=await signIn('executive','partnerships');
    const ops=await signIn('operations','operations');
    const lead=await signIn('lead','operations');
    const worker=await signIn('worker','operations');
    const donor=await signIn('donor','donor');
    const other=await signIn('donor2','donor');
    const receiver=await signIn('receiver','receiver');
    const otherReceiver=await signIn('receiver2','receiver');
    assert.equal((await page('/operations?section=projects',donor)).location,'/donor');
    assert.equal((await page('/operations?section=reviews',worker)).location,'/operations');
    assert.equal((await page('/partnerships')).location,'/login');
    const signup=await fetch(origin+'/api/auth/sign-up/email',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify({name:'Synthetic signup',email:'new@groundtruth.local',password:demoPassword})});
    assert.ok(!signup.ok);
    console.log('PASS: repeatable synthetic seed, seven roles, route guards and disabled signup');

    const assertSaved=async(...args:Parameters<typeof action>)=>{
      const result=await action(...args);
      assert.equal(result.status,200, 'Action '+args[1]);
      assert.match(result.html,/Saved\.|Submitted for review\./);
    };
    const requests='/donor?section=requests';
    const portfolio='/operations?section=projects';
    const assessments='/operations?section=assessments';
    const proposals='/donor?section=proposals';
    const taskPage='/operations?section=tasks';
    const reviews='/operations?section=reviews';
    const reports='/partnerships?section=reports';
    async function post(operation:string, fields:Record<string,string>, session?:Session, requestOrigin=origin) {
      const body=new FormData();
      for(const [name,value] of Object.entries(fields))body.set(name,value);
      return fetch(origin+'/api/workflow/'+operation,{
        method:'POST',body,headers:{origin:requestOrigin,...(session?{cookie:session.cookie}:{})},signal:AbortSignal.timeout(20000)
      });
    }
    assert.equal((await post('createRequest',{})).status,401);
    assert.equal((await post('createRequest',{},donor,'https://example.invalid')).status,403);
    assert.equal((await post('createTask',{},worker)).status,403);
    assert.equal((await post('review',{},worker)).status,403);
    assert.equal((await post('publishReport',{},executive)).status,403);
    assert.equal((await page('/receiver')).location,'/login');
    assert.equal((await page('/receiver',donor)).location,'/donor');
    assert.equal((await page('/operations?section=receivers',receiver)).location,'/receiver');
    assert.equal((await page('/operations?section=receivers',lead)).location,'/operations');
    const initialReceiver=await page('/receiver',receiver);
    assert.equal(initialReceiver.status,200);
    assert.match(initialReceiver.cacheControl??'',/private.*no-store/);
    assert.match(initialReceiver.html,/Demo Community Clinic/);
    assert.match(initialReceiver.html,/Community health outreach/);
    assert.match(initialReceiver.html,/₹12,500\.50/);
    assert.match(initialReceiver.html,/24 h 30 min/);
    assert.doesNotMatch(initialReceiver.html,/₹5,00,000|Demo Learning Centre/);
    const seedProject='00000000-0000-4000-8000-000000000003';
    const seedDetail='/receiver?section=projects&project='+seedProject;
    assert.match((await page(seedDetail,receiver)).html,/Screening supplies and outreach sessions/);
    assert.equal((await page(seedDetail,otherReceiver)).status,404);
    assert.equal((await page('/receiver?section=projects&project=invalid',receiver)).status,404);
    assert.doesNotMatch((await page('/receiver',otherReceiver)).html,/Community health outreach|₹12,500\.50/);
    await assertSaved(ops,'/operations?section=receivers',button('Save organization'),{name:'Acceptance Learning Institution',type:'INSTITUTION',location:'Chennai'});
    const receiverOrg=await one('SELECT id FROM receiver_organizations WHERE name=$1',['Acceptance Learning Institution']);
    await script('receiver-account',{...env,IMPACTBRIDGE_RECEIVER_PASSWORD:demoPassword},['Acceptance Learning Institution','receiver3@groundtruth.local','Demo Coordinator']);
    const newReceiver=await signIn('receiver3','receiver');
    assert.match((await page('/receiver',newReceiver)).html,/no active or completed projects/);
    const seededReceiverOrg=await one('SELECT receiver_id FROM profiles WHERE user_id=$1',[receiver.id]);
    assert.equal((await post('assignReceiver',{project:seedProject,receiver:receiverOrg.id},ops)).status,400);
    assert.equal((await post('assignReceiver',{project:seedProject,receiver:receiverOrg.id},receiver)).status,403);
    const donorAccounts='/partnerships?section=donors';
    assert.equal((await post('saveDonor',{name:'Missing executive'},manager)).status,400);
    assert.equal((await post('saveDonor',{name:'Wrong role',owner:ops.id},manager)).status,400);
    await assert.rejects(()=>db.query("INSERT INTO donors(name) VALUES('No owner')"),{code:'23502'});
    await assert.rejects(()=>db.query("INSERT INTO donors(name,account_owner_id) VALUES('Wrong role',$1)",[ops.id]),{code:'23503'});
    await assertSaved(manager,donorAccounts,button('Save donor account'),{
      name:'Acceptance Synthetic Trust',contact:'Demo contact',email:'synthetic@example.invalid',owner:executive.id
    });
    assert.equal((await one('SELECT account_owner_id FROM donors WHERE name=$1',['Acceptance Synthetic Trust'])).account_owner_id,executive.id);
    const donorId=(await one('SELECT donor_id FROM profiles WHERE user_id=$1',[donor.id])).donor_id;
    const businessDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const day=(offset:number)=>new Date(Date.parse(businessDate+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);

    const offerPage=await page(requests,donor);
    assert.match(offerPage.html,/<input(?=[^>]*name="location")(?=[^>]*role="combobox")[^>]*>/);
    assert.match(offerPage.html,/<textarea(?=[^>]*name="notes")(?=[^>]*rows="6")[^>]*>/);
    const locationSearch=async(query:string)=>{
      const response=await fetch(origin+'/api/locations?'+new URLSearchParams({q:query}),{headers:{cookie:donor.cookie}});
      assert.equal(response.status,200);
      return (await response.json()).locations as {id:number;name:string;context:string}[];
    };
    assert.equal((await locationSearch('madra'))[0].name,'Chennai');
    assert.ok((await locationSearch('tamil na')).some(place=>place.name==='Tamil Nadu'));
    const villages=await locationSearch('rampu');
    assert.equal(villages.length,2);
    assert.ok(villages.some(place=>place.context.includes('Sitapur')));
    assert.ok(villages.some(place=>place.context.includes('Patna')));
    assert.deepEqual(await locationSearch('Unlisted fictional location'),[]);
    assert.match(offerPage.html,/Preferred sector[\s\S]*?<select[^>]+name="sector"[\s\S]*?Healthcare[\s\S]*?Custom sector/);
    assert.doesNotMatch(offerPage.html,/Preferred vertical/);
    const invalidLocation=await action(donor,requests,button('Record offer'),{budget:'100000.25',sector:'Education',location:'Unknown test location',locationId:'1264527'});
    assert.equal(invalidLocation.status,400);
    assert.equal(JSON.parse(invalidLocation.html).field,'location');
    const offerNotes='Acceptance fixture\nA second line of notes.';
    await assertSaved(donor,requests,button('Record offer'),{budget:'100000.25',sector:'Education',location:'Chennai',locationId:'1264527',notes:offerNotes});
    const request=await one('SELECT id,notes,preferred_vertical,preferred_place_id,preferred_place_label FROM funding_requests WHERE donor_id=$1 AND preferred_location=$2',[donorId,'Chennai']);
    assert.equal(request.preferred_vertical,'Education');
    assert.equal(request.preferred_place_id,1264527);
    assert.match(request.preferred_place_label,/Tamil Nadu/);
    assert.equal(request.notes.replaceAll('\r\n','\n'),offerNotes);
    await assertSaved(ops,portfolio,button('Register project'),{title:'Acceptance Learning Project',vertical:'Education',site:'Chennai',
      scope:'Synthetic project with an executable site deliverable.',target:'90',estimate:'40000.25',status:'READY'});
    const project=await one('SELECT id FROM projects WHERE title=$1',['Acceptance Learning Project']);
    const delivery='/operations?section=delivery&match='+project.id;
    const receiverDetail='/receiver?section=projects&project='+project.id;
    assert.match((await page(portfolio,ops)).html,/Manage receiver and delivery/);
    await assertSaved(ops,delivery,recordButton('Assign receiver',project.id),{receiver:receiverOrg.id});
    assert.equal((await page(receiverDetail,newReceiver)).status,404);
    const match='/partnerships?section=matching&match='+request.id;
    assert.match((await page(match,executive)).html,/Acceptance Learning Project/);
    await assertSaved(executive,match,recordButton('Send proposal',project.id),{});
    const proposal=await one('SELECT id FROM proposals WHERE project_id=$1',[project.id]);
    assert.doesNotMatch((await page(proposals,other)).html,/Acceptance Learning Project/);
    await assertSaved(donor,proposals,recordButton('Accept',proposal.id),{decision:'ACCEPTED'});
    await assert.rejects(()=>db.query("UPDATE proposals SET amount_inr=1 WHERE id=$1",[proposal.id]),/immutable/);
    const staffProposals=(await page('/partnerships?section=proposals&status=ACCEPTED&q=Acceptance+Learning',executive)).html;
    assert.match(staffProposals,/Acceptance Learning Project/);
    assert.doesNotMatch(staffProposals,/>Accept<\/button>/);
    assert.doesNotMatch((await page('/partnerships?section=proposals&status=SENT&q=Acceptance+Learning',executive)).html,/Acceptance Learning Project/);
    const overview=(await page('/partnerships?section=overview',manager)).html;
    assert.match(overview,/ACTIVE PROJECTS/);
    assert.match(overview,/PENDING PROPOSALS/);
    const accepted=await one('SELECT status,allocated_inr,donor_id FROM projects WHERE id=$1',[project.id]);
    assert.deepEqual(accepted,{status:'ACTIVE',allocated_inr:'40000.25',donor_id:donorId});
    assert.match((await page(receiverDetail,newReceiver)).html,/No spend recorded/);
    assert.equal((await page(receiverDetail,receiver)).status,404);
    assert.equal((await post('assignReceiver',{project:project.id,receiver:seededReceiverOrg.receiver_id},ops)).status,400);
    const entry={entry:randomUUID(),project:project.id,day:day(-1),spent:'1250.75',minutes:'95',description:'Materials and setup'};
    assert.equal((await post('recordDeliveryEntry',entry,newReceiver)).status,403);
    assert.equal((await post('recordDeliveryEntry',entry,lead)).status,403);
    assert.equal((await post('recordDeliveryEntry',{...entry,day:day(2)},ops)).status,400);
    assert.equal((await post('recordDeliveryEntry',{...entry,spent:'-1'},ops)).status,400);
    assert.equal((await post('recordDeliveryEntry',{...entry,spent:'0',minutes:'0'},ops)).status,400);
    await assertSaved(ops,delivery,recordButton('Record entry',project.id),entry);
    assert.equal((await post('recordDeliveryEntry',entry,ops)).status,200);
    assert.equal((await post('recordDeliveryEntry',{...entry,spent:'2500'},ops)).status,400);
    const timeOnly={entry:randomUUID(),project:project.id,day:day(-1),minutes:'35',description:'Travel and preparation'};
    await assertSaved(ops,delivery,recordButton('Record entry',project.id),timeOnly);
    const deliveryView=(await page(receiverDetail,newReceiver)).html;
    assert.match(deliveryView,/₹1,250\.75/);
    assert.match(deliveryView,/2 h 10 min/);
    assert.doesNotMatch(deliveryView,/₹40,000\.25/);
    assert.equal((await post('voidDeliveryEntry',{project:project.id,entry:timeOnly.entry,reason:'Duplicate work log'},newReceiver)).status,403);
    await assertSaved(ops,delivery,recordButton('Void entry',timeOnly.entry),{reason:'Duplicate work log'});
    const corrected=(await page(receiverDetail,newReceiver)).html;
    assert.doesNotMatch(corrected,/Duplicate work log|Travel and preparation|2 h 10 min/);
    assert.match(corrected,/1 h 35 min/);
    assert.equal((await one(`SELECT count(*)::int n FROM audit_events WHERE entity_type='project_delivery_entries' AND entity_id=$1 AND actor_id=$2`,[timeOnly.entry,ops.id])).n,2);
    const alternateLead=await one('SELECT id FROM "user" WHERE email=$1',['lead2@groundtruth.local']);
    await assertSaved(ops,portfolio,recordButton('Assign lead',project.id),{lead:lead.id});
    const assignedProject=await page(portfolio+'&q=Acceptance+Learning+Project',ops);
    assert.equal(assignedProject.status,200);
    assert.match(assignedProject.html,/Project lead: Team Lead 1<\/p>/);
    assert.doesNotMatch(assignedProject.html,/<form[^>]*action="\/api\/workflow\/assignLead"/);
    assert.equal((await post('assignLead',{project:project.id,lead:alternateLead.id},ops)).status,400);
    assert.equal((await one('SELECT lead_id FROM projects WHERE id=$1',[project.id])).lead_id,lead.id);
    await assertSaved(lead,portfolio,recordButton('Save milestone',project.id),{title:'Learning session',description:'Synthetic verification',weight:'2',due:day(3)});
    const milestone=await one('SELECT id FROM milestones WHERE project_id=$1',[project.id]);
    await assertSaved(lead,portfolio,recordButton('Save task',milestone.id),{title:'Verify learning session',worker:worker.id,due:day(2),description:'Check the session materials',target:'One verified session'});
    const task=await one('SELECT id FROM tasks WHERE milestone_id=$1',[milestone.id]);
    const unrelated=await signIn('worker2','operations');
    assert.doesNotMatch((await page(taskPage,unrelated)).html,/Verify learning session/);
    assert.equal((await post('submitProgress',{task:task.id,clientKey:randomUUID(),pct:'50',note:'Out of scope'},unrelated)).status,400);
    const submit=recordButton('Submit for review',task.id);
    const imageBytes=await sharp({create:{width:16,height:16,channels:3,background:'#0f766e'}}).png().toBuffer();
    const photo=new File([new Uint8Array(imageBytes)],'synthetic.png',{type:'image/png'});
    const invalidPeriod=await action(manager,reports,button('Schedule report'),{project:project.id,kind:'Monthly',start:day(1),end:day(0),mode:'DUE'});
    assert.equal(invalidPeriod.status,400);
    assert.equal(JSON.parse(invalidPeriod.html).field,'end');
    const invalid=await action(worker,taskPage,submit,{pct:'100',note:'Invalid file check',files:new File(['not an image'],'bad.png',{type:'image/png'})});
    assert.match(invalid.html,/Invalid image/);
    const retryKey=randomUUID();
    await assertSaved(worker,taskPage,submit,{clientKey:retryKey,pct:'65',note:'Claim awaiting review',files:photo});
    await assertSaved(worker,taskPage,submit,{clientKey:retryKey,pct:'65',note:'Claim awaiting review',files:photo});
    assert.equal((await one('SELECT count(*)::int n FROM progress_updates WHERE task_id=$1',[task.id])).n,1);
    const pending=await one(`SELECT u.id,e.id evidence FROM progress_updates u JOIN evidence e ON e.update_id=u.id WHERE u.task_id=$1`,[task.id]);
    assert.equal((await page('/api/evidence/'+pending.evidence,donor)).status,404);
    assert.equal((await page('/api/evidence/'+pending.evidence,worker)).status,200);
    assert.equal((await page('/api/evidence/'+pending.evidence)).status,401);
    assert.equal((await one('SELECT verified_pct FROM verified_tasks WHERE id=$1',[task.id])).verified_pct,0);
    assert.match((await page(receiverDetail,newReceiver)).html,/aria-valuenow="0"/);
    await assertSaved(lead,reviews,recordButton('Return',pending.id),{decision:'RETURNED',reason:'Please include the completed session.'});
    assert.match((await page('/operations?section=history',worker)).html,/Please include the completed session/);
    await assertSaved(worker,taskPage,submit,{pct:'100',note:'Completed with demonstration evidence',files:photo});
    const submitted=await one(`SELECT u.id,e.id evidence FROM progress_updates u JOIN evidence e ON e.update_id=u.id WHERE u.task_id=$1 AND u.review_status='PENDING'`,[task.id]);
    await assertSaved(lead,reviews,recordButton('Approve',submitted.id),{decision:'APPROVED',visible:'on'});
    const readyEvidence=await fetch(origin+'/api/evidence/'+submitted.evidence,{headers:{cookie:donor.cookie}});
    assert.equal(readyEvidence.status,200);
    assert.equal(readyEvidence.headers.get('cache-control'),'private, no-store');
    assert.equal((await page('/api/evidence/'+submitted.evidence,other)).status,404);
    assert.equal((await page('/api/evidence/'+submitted.evidence,newReceiver)).status,404);
    const verifiedReceiver=(await page(receiverDetail,newReceiver)).html;
    assert.match(verifiedReceiver,/aria-valuenow="100"/);
    assert.match(verifiedReceiver,/Learning session/);
    assert.doesNotMatch(verifiedReceiver,/synthetic\.png|Claim awaiting review/);
    assert.equal((await one('SELECT verified_pct FROM verified_tasks WHERE id=$1',[task.id])).verified_pct,100);
    assert.match((await page('/donor?section=projects&q=Acceptance+Learning',donor)).html,/aria-valuenow="100"/);
    assert.doesNotMatch((await page('/donor?section=projects',other)).html,/Acceptance Learning Project/);
    const live=await page('/summary/'+project.id,donor);
    assert.equal(live.status,200);
    assert.match(live.html,/Live progress summary/);
    assert.match(live.html,/synthetic\.png/);
    assert.doesNotMatch(live.html,new RegExp('api/evidence/'+pending.evidence));
    assert.equal((await page('/summary/'+project.id,other)).status,404);
    await assertSaved(ops,portfolio,recordButton('Complete project',project.id),{});
    assert.match((await page(receiverDetail,newReceiver)).html,/COMPLETED/);
    console.log('PASS: receiver provisioning, organization scope, verified milestones, actual spend and time, idempotent logging, correction audit and evidence boundaries');
    console.log('PASS: budget intake, matching, proposal, owner scope, assignment, private upload, return, approval and project closure');

    await assertSaved(manager,reports,button('Schedule report'),{project:project.id,kind:'Monthly',start:day(-2),end:day(0),due:day(2),mode:'DUE'});
    const report=await one('SELECT id,status FROM reports WHERE project_id=$1',[project.id]);
    assert.equal(report.status,'DUE');
    await assertSaved(executive,reports,recordButton('Prepare draft',report.id),{});
    assert.match((await page('/reports/'+report.id,manager)).html,/Draft preview/);
    assert.equal((await page('/reports/'+report.id,donor)).status,404);
    await assertSaved(manager,reports,recordButton('Publish report',report.id),{explanation:'Synthetic delay explanation'});
    const published=await page('/reports/'+report.id,donor);
    assert.match(published.html,/Synthetic delay explanation/);
    assert.match(published.html,/synthetic\.png/);
    assert.equal((await page('/reports/'+report.id,other)).status,404);
    const snapshot=await one('SELECT snapshot FROM reports WHERE id=$1',[report.id]);
    assert.equal(snapshot.snapshot.publishedBy,manager.id);
    assert.equal(snapshot.snapshot.periodStart,day(-2));
    assert.equal(snapshot.snapshot.periodEnd,day(0));
    assert.ok(snapshot.snapshot.approvedUpdateIds.includes(submitted.id));
    assert.doesNotMatch(published.html,new RegExp(manager.id));
    const firstReportPage=(await page(reports,manager)).html.replaceAll('<!-- -->','');
    const secondReportPage=(await page(reports+'&page=2',manager)).html.replaceAll('<!-- -->','');
    assert.ok(firstReportPage.includes('Page 1 of 2'));
    assert.ok(secondReportPage.includes('Page 2 of 2'));
    assert.equal(firstReportPage.split('class="item"').length-1,20);
    assert.equal(secondReportPage.split('class="item"').length-1,1);
    assert.ok(!secondReportPage.includes('/reports/'+report.id));
    await db.query('UPDATE projects SET title=$1 WHERE id=$2',['Later project title',project.id]);
    assert.match((await page('/reports/'+report.id,donor)).html,/Acceptance Learning Project/);
    assert.match((await page('/summary/'+project.id,donor)).html,/Later project title/);
    assert.deepEqual((await one('SELECT snapshot FROM reports WHERE id=$1',[report.id])).snapshot,snapshot.snapshot);
    await assert.rejects(()=>db.query('DELETE FROM reports WHERE id=$1',[report.id]),/immutable/);
    console.log('PASS: report schedule, preview scope, verified evidence, publish and immutable snapshot');

    const customOffer={budget:'150000',sector:'custom',location:'Jaipur',locationId:'1269515'};
    const missingCustomSector=await action(donor,requests,button('Record offer'),customOffer);
    assert.equal(missingCustomSector.status,400);
    assert.equal(JSON.parse(missingCustomSector.html).field,'customSector');
    const invalidSector=await action(donor,requests,button('Record offer'),{...customOffer,sector:'unknown'});
    assert.equal(invalidSector.status,400);
    assert.equal(JSON.parse(invalidSector.html).field,'sector');
    await assertSaved(donor,requests,button('Record offer'),{...customOffer,customSector:'  Urban Biodiversity  '});
    const custom=await one('SELECT id,preferred_vertical FROM funding_requests WHERE donor_id=$1 AND preferred_location=$2',[donorId,'Jaipur']);
    assert.equal(custom.preferred_vertical,'Urban Biodiversity');
    const noMatch='/partnerships?section=matching&match='+custom.id;
    assert.match((await page(noMatch,executive)).html,/No eligible projects/);
    const offerFields={request:custom.id};
    const confirmedClosure={...offerFields,confirmAssessmentCosts:'yes'};
    assert.equal((await post('requestAssessment',offerFields,other)).status,400);
    await assertSaved(donor,requests,recordButton('Request assessment',custom.id),{needs:'Synthetic site needs analysis'});
    assert.equal((await post('requestAssessment',offerFields,donor)).status,400);
    const assessment=await one('SELECT id FROM assessments WHERE request_id=$1',[custom.id]);
    assert.equal((await one('SELECT requested_by FROM assessments WHERE id=$1',[assessment.id])).requested_by,donor.id);
    for(const [route,session] of [[requests,donor],['/partnerships?section=requests',manager]] as const){
      const rendered=await page(route,session);
      assert.equal(rendered.status,200);
      assert.match(rendered.html,/<dialog[^>]+offerClosureDialog/);
      assert.match(rendered.html,/the donor must allocate the full assessment cost before the offer can close/);
    }
    for(const session of [donor,manager,executive,other]){
      assert.equal((await post('closeRequest',confirmedClosure,session)).status,400);
    }
    const assessmentFields={...offerFields,assessment:assessment.id};
    const quote={...assessmentFields,cost:'1250.50',reason:'Site visit and materials'};
    assert.equal((await post('requestAssessmentCost',quote,donor)).status,403);
    assert.equal((await post('requestAssessmentCost',{...quote,cost:'0'},ops)).status,400);
    await assertSaved(ops,assessments,recordButton('Request assessment cost',assessment.id),{cost:quote.cost,reason:quote.reason});
    assert.match((await page(requests,donor)).html,/Site visit and materials/);
    assert.doesNotMatch((await page(requests,other)).html,/Site visit and materials/);
    assert.equal((await post('closeRequest',confirmedClosure,manager)).status,400);
    assert.equal((await post('allocateAssessmentCost',quote,manager)).status,403);
    assert.equal((await post('allocateAssessmentCost',quote,other)).status,400);
    assert.equal((await post('allocateAssessmentCost',{...quote,cost:'1250.49'},donor)).status,400);
    await assertSaved(donor,requests,recordButton('Allocate assessment cost',assessment.id),{});
    assert.equal((await post('allocateAssessmentCost',quote,donor)).status,400);
    assert.equal((await post('requestAssessmentCost',quote,ops)).status,400);
    const allocatedCost=await one('SELECT cost_inr,cost_requested_by,cost_allocated_by FROM assessments WHERE id=$1',[assessment.id]);
    assert.deepEqual(allocatedCost,{cost_inr:'1250.50',cost_requested_by:ops.id,cost_allocated_by:donor.id});
    assert.equal((await post('closeRequest',offerFields,manager)).status,400);
    await assertSaved(ops,assessments,recordButton('Assign assessment',assessment.id),{lead:lead.id});
    const assignedAssessment=await page(assessments+'&q=Synthetic+site+needs+analysis',ops);
    assert.equal(assignedAssessment.status,200);
    assert.match(assignedAssessment.html,/Team lead: (?:<!-- -->)?Team Lead 1<\/p>/);
    assert.doesNotMatch(assignedAssessment.html,/<form[^>]*action="\/api\/workflow\/assignAssessment"/);
    assert.equal((await post('assignAssessment',{assessment:assessment.id,lead:alternateLead.id},ops)).status,400);
    const detail={site:'Jaipur',district:'Jaipur',state:'Rajasthan',vertical:'Urban Biodiversity',needs:'Establish site baseline',
      scope:'Synthetic deliverable and timeline',start:day(0),end:day(25),cost:'60000',target:'50'};
    await assertSaved(lead,assessments,recordButton('Submit assessment',assessment.id),detail);
    await assertSaved(ops,assessments,recordButton('Return for revision',assessment.id),{decision:'RETURNED',reason:'Add a baseline.'});
    const returnedAssessment=await page(assessments+'&status=RETURNED&q=Jaipur',ops);
    assert.equal(returnedAssessment.status,200);
    assert.match(returnedAssessment.html,/Team lead: (?:<!-- -->)?Team Lead 1<\/p>/);
    assert.doesNotMatch(returnedAssessment.html,/<form[^>]*action="\/api\/workflow\/assignAssessment"/);
    assert.equal((await post('assignAssessment',{assessment:assessment.id,lead:alternateLead.id},ops)).status,400);
    assert.deepEqual(await one('SELECT status,lead_id FROM assessments WHERE id=$1',[assessment.id]),{status:'RETURNED',lead_id:lead.id});
    await assertSaved(lead,assessments,recordButton('Submit assessment',assessment.id),{...detail,scope:'Baseline and synthetic deliverable'});
    await assertSaved(ops,assessments,recordButton('Approve into ready project',assessment.id),{decision:'APPROVED'});
    const curated=await one('SELECT id,status FROM projects WHERE assessment_id=$1',[assessment.id]);
    assert.equal(curated.status,'READY');
    const assessedPortfolio='/partnerships?section=projects&q=Jaipur';
    assert.match((await page(assessedPortfolio,executive)).html,/Community project · Jaipur/);
    await assertSaved(executive,noMatch,recordButton('Send proposal',curated.id),{});
    const customProposal=await one('SELECT id FROM proposals WHERE project_id=$1',[curated.id]);
    await assertSaved(donor,proposals,recordButton('Accept',customProposal.id),{decision:'ACCEPTED'});
    assert.equal((await one('SELECT status FROM projects WHERE id=$1',[curated.id])).status,'ACTIVE');
    const risk=(await page('/operations?section=overview',ops)).html;
    assert.match(risk,/Action queue/);
    assert.match(risk,/school reading circles/i);
    assert.ok((await one("SELECT count(*)::int n FROM audit_events WHERE entity_id=$1",[custom.id])).n>0);
    await assertSaved(manager,'/partnerships?section=requests',recordButton('Confirm close offer',custom.id),{});
    assert.equal((await one('SELECT status FROM funding_requests WHERE id=$1',[custom.id])).status,'CLOSED');
    assert.equal((await one('SELECT status FROM projects WHERE id=$1',[curated.id])).status,'ACTIVE');
    const directOffer=await one(`INSERT INTO funding_requests(donor_id,budget_inr,created_by,notes)
      VALUES($1,2500,$2,'Direct closure fixture') RETURNING id`,[donorId,donor.id]);
    await assertSaved(donor,requests+'&q=Direct+closure+fixture',recordButton('Close offer',directOffer.id),{});
    assert.equal((await one('SELECT status FROM funding_requests WHERE id=$1',[directOffer.id])).status,'CLOSED');
    console.log('PASS: donor assessment request, scoped cost quote and allocation, confirmed and direct offer closure');
    const manifest=await fetch(origin+'/manifest.webmanifest').then(response=>response.json());
    assert.equal(manifest.display,'standalone');
    assert.equal(manifest.icons.length,2);
    assert.equal((await page('/offline')).status,200);

    if(web){const exited=once(web,'exit');web.kill();await exited;web=undefined;}
    await start();
    assert.match((await page('/reports/'+report.id,donor)).html,/Acceptance Learning Project/);
    assert.equal((await page('/api/evidence/'+submitted.evidence,donor)).status,200);
    const executive2=await signIn('executive2','partnerships');
    const transferredProjects='/partnerships?section=projects&q=Later+project+title';
    const transferredOffers='/partnerships?section=requests&q=AMD';
    const transferredProposals='/partnerships?section=proposals&q=Acceptance+Learning';
    const publishedRoute='/reports/'+report.id;
    const evidence='/api/evidence/'+submitted.evidence;
    assert.match((await page(transferredProjects,executive)).html,/Relationship owner: (?:<!-- -->)?Executive 1/);
    assert.equal((await page(publishedRoute,executive2)).status,404);
    assert.equal((await page(evidence,executive2)).status,404);
    const transfer={donor:donorId,name:'AMD',owner:executive2.id};
    assert.equal((await post('saveDonor',transfer,executive)).status,403);
    assert.equal((await post('assignOwner',{request:request.id,owner:executive.id},manager)).status,404);
    assert.equal((await post('assignProjectOwner',{project:project.id,owner:executive.id},manager)).status,404);
    await assertSaved(manager,donorAccounts,recordButton('Save donor account',donorId),transfer);
    for(const route of [transferredProjects,transferredProposals,assessedPortfolio]){
      assert.match((await page(route,executive)).html,/No (projects|proposals) match/);
      assert.doesNotMatch((await page(route,executive2)).html,/No (projects|proposals) match/);
    }
    for(const status of ['OPEN','CLOSED']){
      const route=transferredOffers+'&status='+status;
      assert.match((await page(route,executive)).html,/No offers match/);
      assert.match((await page(route,executive2)).html,/Relationship owner: (?:<!-- -->)?Executive 2/);
    }
    assert.match((await page('/partnerships?section=projects&q=Community+health+outreach',executive)).html,/Community health outreach/);
    assert.equal((await post('requestAssessment',{request:request.id},executive)).status,400);
    for(const route of [publishedRoute,evidence]){
      assert.equal((await page(route,executive)).status,404);
      assert.equal((await page(route,executive2)).status,200);
      assert.equal((await page(route,donor)).status,200);
    }
    console.log('PASS: one executive per donor, donor-level transfer of open and closed offers, projects, proposals, reports and evidence');
    const logout=await fetch(origin+'/api/auth/sign-out',{method:'POST',headers:{origin,cookie:donor.cookie}});
    assert.ok(logout.ok);
    assert.equal((await page('/donor',donor)).location,'/login');
    console.log('PASS: assessment rework and activation, risk queue, audit trail, PWA endpoints, restart persistence and logout');
  } catch(error) {
    if(logs)console.error(logs);
    throw error;
  } finally {
    if(web && web.exitCode===null){const exited=once(web,'exit');web.kill();await exited;}
    await db.end();
    await parent.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
    await parent.end();
    const tempRoot=path.resolve(tmpdir());
    const target=path.resolve(storage);
    if(path.dirname(target)===tempRoot && path.basename(target).startsWith('impactbridge-acceptance-'))await rm(target,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1});
