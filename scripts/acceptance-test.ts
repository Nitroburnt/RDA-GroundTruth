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
  return {status:response.status, html:await response.text(), location:response.headers.get('location')};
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

async function script(name:string,env:NodeJS.ProcessEnv) {
  const child=spawn(process.execPath,['--import','tsx','scripts/'+name+'.ts'],{env,stdio:'inherit',windowsHide:true});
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
  const env={...process.env,DATABASE_URL:url.toString(),BETTER_AUTH_URL:origin,LOCAL_EVIDENCE_DIR:storage};
  const db=new Pool({connectionString:url.toString()});
  let web:ChildProcess|undefined;
  let logs='';
  try {
    await parent.query('CREATE SCHEMA '+schema);
    await script('auth-migrate',env);
    await script('migrate',env);
    await script('seed',env);
    await script('seed',env);
    const expected={profiles:12,donors:4,funding_requests:6,assessments:3,projects:18,proposals:8,milestones:54,tasks:108,progress_updates:70,evidence:25,reports:20};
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
      const email=name+'@impactbridge.local';
      const attempt=()=>fetch(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin,'content-type':'application/json'},
        body:JSON.stringify({email,password:'ImpactDemo-'+name+'-2026!'})});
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
    assert.equal((await page('/operations?section=projects',donor)).location,'/donor');
    assert.equal((await page('/operations?section=reviews',worker)).location,'/operations');
    assert.equal((await page('/partnerships')).location,'/login');
    const signup=await fetch(origin+'/api/auth/sign-up/email',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify({name:'Synthetic signup',email:'new@impactbridge.local',password:'notAuthorized123!'})});
    assert.ok(!signup.ok);
    console.log('PASS: repeatable synthetic seed, six roles, route guards and disabled signup');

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
    await assertSaved(manager,'/partnerships?section=donors',button('Save donor account'),{
      name:'Acceptance Synthetic Trust',contact:'Demo contact',email:'synthetic@example.invalid',owner:executive.id
    });
    assert.equal((await one('SELECT account_owner_id FROM donors WHERE name=$1',['Acceptance Synthetic Trust'])).account_owner_id,executive.id);
    const donorId=(await one('SELECT donor_id FROM profiles WHERE user_id=$1',[donor.id])).donor_id;
    const day=(offset:number)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);

    await assertSaved(donor,requests,button('Record request'),{budget:'100000.25',vertical:'Education',location:'Test Learning Site',notes:'Acceptance fixture'});
    const request=await one('SELECT id FROM funding_requests WHERE donor_id=$1 AND preferred_location=$2',[donorId,'Test Learning Site']);
    await assertSaved(ops,portfolio,button('Save inventory project'),{title:'Acceptance Learning Project',vertical:'Education',site:'Test Learning Site',
      scope:'Synthetic project with an executable site deliverable.',target:'90',estimate:'40000.25',status:'READY'});
    const project=await one('SELECT id FROM projects WHERE title=$1',['Acceptance Learning Project']);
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
    await assertSaved(ops,portfolio,recordButton('Assign lead',project.id),{lead:lead.id});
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
    await assertSaved(lead,reviews,recordButton('Return',pending.id),{decision:'RETURNED',reason:'Please include the completed session.'});
    assert.match((await page('/operations?section=history',worker)).html,/Please include the completed session/);
    await assertSaved(worker,taskPage,submit,{pct:'100',note:'Completed with demonstration evidence',files:photo});
    const submitted=await one(`SELECT u.id,e.id evidence FROM progress_updates u JOIN evidence e ON e.update_id=u.id WHERE u.task_id=$1 AND u.review_status='PENDING'`,[task.id]);
    await assertSaved(lead,reviews,recordButton('Approve',submitted.id),{decision:'APPROVED',visible:'on'});
    const readyEvidence=await fetch(origin+'/api/evidence/'+submitted.evidence,{headers:{cookie:donor.cookie}});
    assert.equal(readyEvidence.status,200);
    assert.equal(readyEvidence.headers.get('cache-control'),'private, no-store');
    assert.equal((await page('/api/evidence/'+submitted.evidence,other)).status,404);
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

    await assertSaved(donor,requests,button('Record request'),{budget:'150000',vertical:'Environment',location:'Test Custom Site'});
    const custom=await one('SELECT id FROM funding_requests WHERE donor_id=$1 AND preferred_location=$2',[donorId,'Test Custom Site']);
    const noMatch='/partnerships?section=matching&match='+custom.id;
    assert.match((await page(noMatch,executive)).html,/No eligible projects/);
    await assertSaved(executive,noMatch,button('Request assessment'),{request:custom.id,needs:'Synthetic site needs analysis'});
    const assessment=await one('SELECT id FROM assessments WHERE request_id=$1',[custom.id]);
    await assertSaved(ops,assessments,recordButton('Assign assessment',assessment.id),{lead:lead.id});
    const detail={site:'Test Custom Site',district:'Test District',state:'Test State',vertical:'Environment',needs:'Establish site baseline',
      scope:'Synthetic deliverable and timeline',start:day(0),end:day(25),cost:'60000',target:'50'};
    await assertSaved(lead,assessments,recordButton('Submit assessment',assessment.id),detail);
    await assertSaved(ops,assessments,recordButton('Return for revision',assessment.id),{decision:'RETURNED',reason:'Add a baseline.'});
    await assertSaved(lead,assessments,recordButton('Submit assessment',assessment.id),{...detail,scope:'Baseline and synthetic deliverable'});
    await assertSaved(ops,assessments,recordButton('Approve into ready project',assessment.id),{decision:'APPROVED'});
    const curated=await one('SELECT id,status FROM projects WHERE assessment_id=$1',[assessment.id]);
    assert.equal(curated.status,'READY');
    await assertSaved(executive,noMatch,recordButton('Send proposal',curated.id),{});
    const customProposal=await one('SELECT id FROM proposals WHERE project_id=$1',[curated.id]);
    await assertSaved(donor,proposals,recordButton('Accept',customProposal.id),{decision:'ACCEPTED'});
    assert.equal((await one('SELECT status FROM projects WHERE id=$1',[curated.id])).status,'ACTIVE');
    const risk=(await page('/operations?section=overview',ops)).html;
    assert.match(risk,/Action queue/);
    assert.match(risk,/school reading circles/i);
    assert.ok((await one("SELECT count(*)::int n FROM audit_events WHERE entity_id=$1",[custom.id])).n>0);
    await assertSaved(manager,'/partnerships?section=requests',recordButton('Close request',custom.id),{});
    assert.equal((await one('SELECT status FROM funding_requests WHERE id=$1',[custom.id])).status,'CLOSED');
    const manifest=await fetch(origin+'/manifest.webmanifest').then(response=>response.json());
    assert.equal(manifest.display,'standalone');
    assert.equal(manifest.icons.length,2);
    assert.equal((await page('/offline')).status,200);

    if(web){const exited=once(web,'exit');web.kill();await exited;web=undefined;}
    await start();
    assert.match((await page('/reports/'+report.id,donor)).html,/Acceptance Learning Project/);
    assert.equal((await page('/api/evidence/'+submitted.evidence,donor)).status,200);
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
