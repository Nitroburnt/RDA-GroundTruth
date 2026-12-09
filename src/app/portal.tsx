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
import ProjectPlan from '@/components/forms/project-plan';
import { ProjectDelivery, ReceiverOrganizations } from '@/components/forms/receiver-management';
import Refresh from './refresh';
import CollapsibleShell from '@/components/layout/collapsible-shell';
import ThemeToggle from '@/components/layout/theme-toggle';
import Matching from '@/components/forms/matching';
import ProgressForm from '@/components/forms/progress-form';
import { AlertTriangle, CalendarClock, CheckCircle2, CircleUserRound, ClipboardCheck, ClipboardList, FileCheck2, FolderKanban, History, House, IndianRupee, Send } from 'lucide-react';
import { projectHealth } from '@/services/health';
import { pageNumber } from '@/lib/portal-pagination';
import { readPortalList } from '@/services/portal-list';
import { ListFilters, ListPager } from '@/components/layout/list-controls';
import ProjectSearch from '@/components/layout/project-search';
import CreateCommitmentDialog from '@/components/forms/create-commitment-dialog';
import RequestFilters from '@/components/forms/request-filters';
import OwnerSelect from '@/components/forms/owner-select';
import DonorDialog from '@/components/forms/donor-dialog';
import ExecutiveDialog from '@/components/forms/executive-dialog';
const money=(x:unknown)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(x||0));
const date=(x:unknown)=>x?new Date(String(x)).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}):'Not set';
export default async function Portal({kind,section='overview',query='',page='1',match,status='',sector='',owner='',donorFilter=''}:{kind:'partnerships'|'operations'|'donor';section?:string;query?:string;page?:string;match?:string;status?:string;sector?:string;owner?:string;donorFilter?:string}) {
 const me=await currentProfile();if(portal(me.role)!==`/${kind}`)redirect(portal(me.role));
 const isManager=me.role==='PARTNERSHIP_MANAGER', exec=me.role==='PARTNERSHIP_EXEC', donor=me.role==='DONOR', ops=me.role==='OPERATIONS_MANAGER',lead=me.role==='TEAM_LEAD',worker=me.role==='FIELD_WORKER';
 const partnership=isManager||exec;
 const search=String(query).trim().slice(0,150);
 const currentPage=pageNumber(page);
 const requestScope=`(($1='DONOR' AND r.donor_id=$2) OR $1='PARTNERSHIP_MANAGER' OR ($1='PARTNERSHIP_EXEC' AND r.partnership_owner_id=$3))`;
 const reportScope=`(($1='DONOR' AND p.donor_id=$2 AND r.status='PUBLISHED') OR $1='PARTNERSHIP_MANAGER' OR ($1='PARTNERSHIP_EXEC' AND p.partnership_owner_id=$3))`;
 const access=[me.role,me.donor_id,me.user_id];
 const proposalScope=`FROM proposals pr JOIN funding_requests r ON r.id=pr.request_id JOIN donors d ON d.id=r.donor_id WHERE ${requestScope}`;
 const statusOptions:Record<string,string[]>={
   requests:['OPEN','CLOSED'],proposals:['SENT','ACCEPTED','DECLINED','WITHDRAWN'],reports:donor?['PUBLISHED']:['DUE','DRAFT','PUBLISHED','NOT_APPLICABLE'],
   assessments:['REQUESTED','IN_PROGRESS','SUBMITTED','RETURNED','APPROVED'],tasks:['NOT_STARTED','IN_PROGRESS','BLOCKED','COMPLETED'],history:['PENDING','APPROVED','RETURNED'],
   reviews:['PENDING'],donors:[]
 };
 const appliedStatus=Object.hasOwn(statusOptions,section)&&statusOptions[section].includes(status)?status:'';
 const list=<Row extends import('pg').QueryResultRow>(name:string,sql:string,params:unknown[],order:string,allowed:boolean)=>
   readPortalList<Row>(sql,params,{active:section===name&&allowed,query:search,status:appliedStatus,page:currentPage,order});
 const requestWhere = `${requestScope} AND ($${access.length+1}='' OR r.preferred_vertical=$${access.length+1}) AND ($${access.length+2}='' OR r.partnership_owner_id::text=$${access.length+2}) AND ($${access.length+3}='' OR r.donor_id::text=$${access.length+3})`;
 const requestParams = [...access, section==='requests'?sector:'', section==='requests'?owner:'', section==='requests'?donorFilter:''];
 const [requestFilterOptions, requestResults,proposalResults,assessmentResults,taskResults,reviewResults,historyResults,reportResults,donorResults]=await Promise.all([
   section==='requests' && partnership ? pool.query(`SELECT
      COALESCE((SELECT json_agg(DISTINCT v ORDER BY v) FROM (SELECT preferred_vertical AS v FROM funding_requests r WHERE ${requestScope} AND preferred_vertical IS NOT NULL) s),'[]'::json) AS sectors,
      COALESCE((SELECT json_agg(json_build_object('id',u.id,'name',u.name) ORDER BY u.name) FROM (SELECT DISTINCT owner.id, owner.name FROM funding_requests r JOIN "user" owner ON owner.id=r.partnership_owner_id WHERE ${requestScope}) u),'[]'::json) AS owners,
      COALESCE((SELECT json_agg(json_build_object('id',d.id,'name',d.name) ORDER BY d.name) FROM (SELECT DISTINCT d.id,d.name FROM funding_requests r JOIN donors d ON d.id=r.donor_id WHERE ${requestScope}) d),'[]'::json) AS donors
   `, access).then(r=>r.rows[0]) : Promise.resolve({sectors:[],owners:[],donors:[]}),
   list('requests',`SELECT r.*, d.name AS donor,owner.name AS owner_name,
     COALESCE((SELECT sum(amount_inr) FROM proposals WHERE request_id=r.id AND status='ACCEPTED'),0) AS allocated,
     concat_ws(' ',d.name,r.preferred_vertical,r.preferred_location,r.notes,owner.name) search_text,r.status list_status
     FROM funding_requests r JOIN donors d ON d.id=r.donor_id
     LEFT JOIN "user" owner ON owner.id=r.partnership_owner_id WHERE ${requestWhere}`,requestParams,'created_at DESC,id DESC',donor||partnership),
   list('proposals',`SELECT pr.id,pr.amount_inr,pr.status,pr.scope_snapshot,pr.created_at,pr.decision_at,d.name AS donor,
     concat_ws(' ',d.name,pr.scope_snapshot->>'title',pr.scope_snapshot->>'site') search_text,pr.status list_status ${proposalScope}`,
     access,'created_at DESC,id DESC',donor||partnership),
   list('assessments',`SELECT a.*,to_char(a.planned_start,'YYYY-MM-DD') start_date,to_char(a.planned_end,'YYYY-MM-DD') end_date,d.name donor,
     concat_ws(' ',d.name,a.site,a.vertical,a.needs) search_text,a.status list_status FROM assessments a JOIN funding_requests r ON r.id=a.request_id
     JOIN donors d ON d.id=r.donor_id WHERE $1='OPERATIONS_MANAGER' OR a.lead_id=$2`,[me.role,me.user_id],'created_at DESC,id DESC',ops||lead),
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
     WHERE ${reportScope}`,access,'created_at DESC,id DESC',donor||partnership),
   list<Parameters<typeof DonorForm>[0]['donor'] & import('pg').QueryResultRow>('donors',`SELECT id,name,contact_name,contact_email,account_owner_id,concat_ws(' ',name,contact_name,contact_email) search_text,'' list_status
     FROM donors WHERE $1='PARTNERSHIP_MANAGER' OR account_owner_id=$2`,[me.role,me.user_id],'name,id',partnership)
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
 const projects=(await pool.query(`SELECT p.id,p.title,p.site,p.vertical,p.scope,p.target_beneficiaries,p.status,p.allocated_inr,p.lead_id,p.estimate_inr,p.district,p.state,p.partnership_owner_id,
    COALESCE(round(sum(m.weight*m.verified_pct)/NULLIF(sum(m.weight),0)),0) progress, lead.name AS lead_name
    FROM projects p LEFT JOIN verified_milestones m ON m.project_id=p.id
    LEFT JOIN "user" lead ON lead.id=p.lead_id
    WHERE ($1='DONOR' AND p.donor_id=$2) OR $1='PARTNERSHIP_MANAGER' OR ($1='PARTNERSHIP_EXEC' AND p.partnership_owner_id=$3)
      OR ($1='OPERATIONS_MANAGER' AND p.status<>'CANCELLED') OR ($1='TEAM_LEAD' AND p.lead_id=$3)
    GROUP BY p.id,lead.name ORDER BY p.created_at DESC,p.id`,[me.role,me.donor_id,me.user_id])).rows;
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
     'id',t.id,'title',t.title,'description',t.description,'assignee_id',t.assignee_id,'target_description',t.target_description,
     'due_date',to_char(t.due_on,'YYYY-MM-DD'),'verified_pct',t.verified_pct,'blocker',t.blocker,
     'pending_hours',extract(epoch from now()-t.pending_since)/3600
   ) ORDER BY t.due_on,t.id) FILTER(WHERE t.id IS NOT NULL),'[]') tasks
   FROM verified_milestones m LEFT JOIN verified_tasks t ON t.milestone_id=m.id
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
 const executives=isManager&&['requests','donors','projects','team'].includes(section)?(await pool.query(`
   SELECT p.user_id,u.name FROM profiles p JOIN "user" u ON u.id=p.user_id WHERE p.role='PARTNERSHIP_EXEC' AND p.active ORDER BY u.name`)).rows:[];
 const donorOptions=section==='requests'&&partnership?(await pool.query(`
   SELECT id,name FROM donors WHERE $1='PARTNERSHIP_MANAGER' OR account_owner_id=$2 ORDER BY name,id`,[me.role,me.user_id])).rows:[];
 const donors=donorResults.items;
 const overviewFunding=section==='overview'&&(donor||partnership)?(await pool.query(`
   SELECT (SELECT count(*) FROM funding_requests r WHERE ${requestScope}) AS requests, COALESCE((SELECT sum(r.budget_inr) FROM funding_requests r WHERE ${requestScope}),0) AS offered_inr, COALESCE((SELECT sum(pr.amount_inr) ${proposalScope} AND pr.status='ACCEPTED'),0) AS allocated_inr, (SELECT count(*) ${proposalScope} AND pr.status='ACCEPTED') AS accepted_proposals, (SELECT count(*) ${proposalScope} AND pr.status='DECLINED') AS declined_proposals,
     (SELECT count(*) ${proposalScope} AND pr.status='SENT') AS pending,
     (SELECT count(*) FROM reports r JOIN projects p ON p.id=r.project_id WHERE ${reportScope} AND r.status='PUBLISHED') AS published,
     (SELECT count(*) FROM reports r JOIN projects p ON p.id=r.project_id WHERE ${reportScope} AND r.status IN ('DUE','DRAFT') AND r.due_on<$4::date) AS overdue,
     (SELECT count(*) FROM reports r JOIN projects p ON p.id=r.project_id WHERE ${reportScope} AND r.status IN ('DUE','DRAFT') AND r.due_on BETWEEN $4::date AND $5::date) AS upcoming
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
       ? 'Monitor Project RAG status, committed funding, pending proposals, and report deadlines.'
       : 'Monitor active projects, open assessments, and progress awaiting review.';
 const nav = [
   {id:'overview',label:'Overview',description:overviewDescription},
   ...(donor||partnership?[{id:'requests',label:'Funding Offers',description:'Record Corporate / Donor funding offers and track allocated and remaining budgets.'}]:[]),
   ...(partnership?[
     {id:'donors',label:'Donor Accounts',description:'View donor accounts, contacts, and Partnerships Executive ownership.'},
     {id:'matching',label:'Project Matching',description:'Match a Corporate / Donor funding offer to eligible projects or request a new assessment.'}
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
 const team=section==='team'?(await pool.query(`SELECT pr.user_id,u.name,u.email,
    (SELECT count(*) FROM donors WHERE account_owner_id=pr.user_id) accounts,
    (SELECT count(*) FROM funding_requests WHERE partnership_owner_id=pr.user_id AND status='OPEN') requests,
    (SELECT count(*) FROM projects WHERE partnership_owner_id=pr.user_id AND status='ACTIVE') projects,
    (SELECT count(*) FROM reports r JOIN projects p ON p.id=r.project_id
       WHERE p.partnership_owner_id=pr.user_id AND r.status IN ('DUE','DRAFT')) reports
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
 const healthSlices = healthCounts.map(({ status: s, count }) => ({
   label: s,
   value: count,
   color: healthColorMap[s] || 'var(--chart-slate)',
 }));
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
 return <CollapsibleShell hasMobileBottomNav={worker} sidebar={<><div className="sidebarNavigation"><div className="brand"><span className="mark">✳</span> ImpactBridge</div><p className="sideLabel">WORKSPACE</p>{nav.filter(item=>item.id!=='profile').map(item=><PortalLink key={item.id} className={section===item.id?'navActive':undefined} aria-current={section===item.id?'page':undefined} href={`/${kind}?section=${item.id}`}>{item.label}</PortalLink>)}</div><div className="sideFoot"><a className={`profileLink${section==='profile'?' navActive':''}`} href={`/${kind}?section=profile`} aria-current={section==='profile'?'page':undefined}><CircleUserRound size={20} aria-hidden="true"/> Profile</a><SignOutButton/></div></>}>{worker&&<nav className="fieldNav" aria-label="Field worker shortcuts">
  {[{id:'overview',label:'Home',Icon:House},{id:'tasks',label:'Tasks',Icon:ClipboardList},{id:'history',label:'Updates',Icon:History},{id:'profile',label:'Profile',Icon:CircleUserRound}].map(({id,label,Icon})=><PortalLink key={id} href={'/operations?section='+id} aria-current={section===id?'page':undefined}><Icon size={19} aria-hidden="true"/>{label}</PortalLink>)}
 </nav>}{section!=='profile'&&section!=='delivery'&&<Refresh/>}<main className="content" id="overview"><header><ThemeToggle/></header><div className="pageHead"><div><p className="eyebrow">{kind.toUpperCase()} PORTAL</p><h1>{section==='overview'?(worker?'Your field work':'Your impact workspace'):activeLabel}</h1><p className="muted">{activeSection.description}</p></div><div className="pageHeadActions"><div className="role">{({PARTNERSHIP_MANAGER:'Partnerships Manager',PARTNERSHIP_EXEC:'Partnerships Executive',OPERATIONS_MANAGER:'Operations Manager',TEAM_LEAD:'Project Lead',FIELD_WORKER:'Field Worker',DONOR:'Corporate / Donor',RECEIVER:'Receiver'} as Record<string,string>)[me.role] ?? me.role.replaceAll('_',' ')}</div>{section==='requests'&&(donor||isManager||exec)&&<CreateCommitmentDialog donorOptions={donorOptions} isDonor={donor}/>}</div></div><div className="workspace">{section==='overview'&&<><div className="stats">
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
      eyebrow="HEALTH"
      title="Portfolio health mix"
      subtitle="Status across your visible projects"
      centerValue={String(projects.length)}
      centerLabel="Projects"
      slices={healthSlices}
    />
    <BarComparisonCard
      eyebrow="VERIFIED PROGRESS"
      title="Active project progress"
      subtitle="Approved milestone completion (%)"
      maxValue={100}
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
 {Object.hasOwn(countBySection,section)&&section!=='requests'&&<ListFilters section={section} query={search} status={appliedStatus} options={statusOptions[section]}/>}
 {section==='requests'&&<RequestFilters section="requests" query={search} status={appliedStatus} options={statusOptions.requests} sector={sector} owner={owner} donor={donorFilter} sectors={(requestFilterOptions as any).sectors||[]} owners={(requestFilterOptions as any).owners||[]} donors={(requestFilterOptions as any).donors||[]}/>}
  {section==='requests'&&(<section id="requests" className="card">
   <div className="sectionHead"><div><p className="eyebrow">BUDGET FIRST</p><h2>Funding Offers</h2></div></div>
   {!requests.length&&<p className="muted">No offers match these filters.</p>}
   <div className="grid">{requests.map(r=><article key={r.id} className="item">
     <b>{r.donor}</b> <span className="badge">{r.status}</span>
     <p>{r.preferred_vertical} · {r.preferred_location}</p>
     <div className="amount">{money(r.budget_inr)} <small>offered</small></div>
     <p>{money(r.allocated)} allocated · {money(Number(r.budget_inr)-Number(r.allocated))} remaining</p>
     {partnership&&<p>Relationship Executive: <strong>{r.owner_name||'Unassigned'}</strong></p>}
     {isManager&&r.status==='OPEN'&&<div className="itemActions">
       <OwnerSelect requestId={r.id} ownerId={r.partnership_owner_id||null} executives={executives} />
       <MutationForm operation="closeRequest" className="inlineActionForm">
         <input type="hidden" name="request" value={r.id}/>
         <button className="secondary smallAction">Close offer</button>
       </MutationForm>
     </div>}
     {isManager&&r.status==='CLOSED'&&<div className="itemActions">
       <MutationForm operation="reopenRequest" className="inlineActionForm">
         <input type="hidden" name="request" value={r.id}/>
         <button type="submit">Open offer</button>
       </MutationForm>
     </div>}
   </article>)}</div>
 </section>)}
{section==='matching'&&((isManager||exec)&&<Matching requests={requests} candidates={candidates} selected={match}/>)}
 {section==='matching'&&((isManager||exec)&&<section className="card"><h2>Request a Need Assessment</h2><MutationForm operation="requestAssessment" className="formgrid filterToolbar"><label>Corporate / Donor Offer<select name="request" required defaultValue=""><option value="" disabled>Select offer</option>{requests.map(r=><option key={r.id} value={r.id}>{r.donor} · {r.preferred_vertical}</option>)}</select></label><label>Assessment brief<input name="needs" maxLength={2000}/></label><button disabled={!requests.length}>Request assessment</button></MutationForm></section>)}
 {section==='assessments'&&((ops||lead)&&<section className="card"><p className="eyebrow">OPERATIONS</p><h2>Assessment Queue</h2>{assessments.length===0?<p className="muted">No assessments in your queue.</p>:assessments.map(a=><article className="item" key={a.id}><b>{a.donor}</b> <span className="badge">{a.status}</span>{a.review_note&&<p>{a.review_note}</p>}{a.site&&<p>{a.site} · {a.proposed_scope} · {money(a.estimate_inr)}</p>}{ops&&['REQUESTED','RETURNED','IN_PROGRESS'].includes(a.status)&&<MutationForm operation="assignAssessment"><input type="hidden" name="assessment" value={a.id}/><label>Project Lead<select name="lead" required defaultValue={a.lead_id||''}><option value="" disabled>Select lead</option>{people.filter(x=>x.role==='TEAM_LEAD').map(x=><option key={x.user_id} value={x.user_id}>{x.name}</option>)}</select></label><button>Assign assessment</button></MutationForm>}{lead&&['IN_PROGRESS','RETURNED'].includes(a.status)&&<MutationForm operation="submitAssessment"><input type="hidden" name="assessment" value={a.id}/><label>Site<input name="site" defaultValue={a.site||''} required/></label><label>District<input name="district" defaultValue={a.district||''}/></label><label>State<input name="state" defaultValue={a.state||''}/></label><label>Sector<input name="vertical" defaultValue={a.vertical||''} required/></label><label>Site needs<textarea name="needs" defaultValue={a.needs||''} required/></label><label>Recommended deliverables<textarea name="scope" defaultValue={a.proposed_scope||''} required/></label><label>Planned start<input name="start" type="date" defaultValue={a.start_date||''} required/></label><label>Planned end<input name="end" type="date" defaultValue={a.end_date||''} required/></label><label>Estimated cost (INR)<input name="cost" type="number" min="0.01" step="0.01" defaultValue={a.estimate_inr||''} required/></label><label>Planned beneficiaries<input name="target" type="number" min="0" defaultValue={a.target_beneficiaries??''} required/></label><button>Submit assessment</button></MutationForm>}{ops&&a.status==='SUBMITTED'&&<MutationForm operation="approveAssessment"><input type="hidden" name="assessment" value={a.id}/><label>Return reason<input name="reason"/></label><div className="inline"><button name="decision" value="APPROVED">Approve into ready project</button><button name="decision" value="RETURNED" className="secondary">Return for revision</button></div></MutationForm>}</article>)}</section>)}
 {section==='proposals'&&(<section id="proposals" className="card"><h2>{donor?'Your proposals':'Proposal history'}</h2>{proposals.length===0?<p className="muted">No proposals match these filters.</p>:proposals.map(p=><article className="item" key={p.id}><h3>{p.scope_snapshot.title}</h3>{!donor&&<p>{p.donor}</p>}<p>Sent {date(p.created_at)}{p.decision_at&&' · Decision recorded '+date(p.decision_at)}</p><p>{p.scope_snapshot.site} · {money(p.amount_inr)} · {p.status}</p><p>{p.scope_snapshot.scope}</p><p>Planned beneficiaries: {p.scope_snapshot.target??"Not specified"}</p>{donor&&p.status==='SENT'&&<MutationForm operation="decide" className="inline"><input type="hidden" name="proposal" value={p.id}/><button name="decision" value="ACCEPTED">Accept</button><button className="secondary" name="decision" value="DECLINED">Decline</button></MutationForm>}</article>)}</section>)}
 {section==='projects'&&<section className="card"><h2>Portfolio</h2>
  <ProjectSearch query={query}/>
  {ops&&<details><summary>Register a project</summary><InventoryForm/></details>}
  {!visibleProjects.length&&<p className="muted">No projects match your search.</p>}
  <div className="grid">{visibleProjects.map(p=><article className="item" key={p.id}>
   <div className="itemTop"><b>{p.title}</b><span className="badge">{p.status}</span></div>
   <p>{p.vertical} · {p.site}</p><p>{p.scope}</p><p>Planned beneficiaries: {p.target_beneficiaries??'Not specified'}</p>
   <p><span className={'badge health-'+String(p.health.status).toLowerCase()}>{p.health.status}</span> {p.health.reason}</p>
   {!donor&&<p>{p.health.action} · Owner: {p.lead_name||'Operations'}</p>}
   <div className="progress" role="progressbar" aria-label="Verified progress" aria-valuenow={Number(p.progress)}><span style={{width:p.progress+'%'}}/></div>
   <p>{p.progress}% verified {p.allocated_inr?' · '+money(p.allocated_inr)+' allocated':''}</p>
   {ops&&<p><PortalLink href={`/operations?section=delivery&match=${p.id}`}>Manage receiver and delivery</PortalLink></p>}
   {ops&&p.status==='ACTIVE'&&<MutationForm operation="assignLead"><input type="hidden" name="project" value={p.id}/>
    <label>Project lead<select name="lead" required defaultValue={p.lead_id||''}><option value="" disabled>Select lead</option>
    {people.filter(x=>x.role==='TEAM_LEAD').map(x=><option key={x.user_id} value={x.user_id}>{x.name}</option>)}</select></label><button>Assign lead</button>
   </MutationForm>}
   {ops&&['DRAFT','READY'].includes(p.status)&&<details><summary>Edit project inventory</summary><InventoryForm project={p}/></details>}
   {isManager&&<details><summary>Assign project owner</summary><MutationForm operation="assignProjectOwner">
     <input type="hidden" name="project" value={p.id}/><label>Executive<select name="owner" required defaultValue={p.partnership_owner_id||''}><option disabled value="">Select executive</option>
     {executives.map(e=><option key={e.user_id} value={e.user_id}>{e.name}</option>)}</select></label><button>Assign owner</button>
   </MutationForm></details>}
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
 {section==='reports'&&((donor||isManager||exec)&&<section className="card"><p className="eyebrow">REPORT LIBRARY</p><h2>Reports</h2>{reports.length===0?<p className="muted">No reports available.</p>:reports.map(r=><article className="item" key={r.id}><b>{r.title} · {r.period_label}</b> <span className="badge">{r.status}</span>{r.due_date&&<p>Due {r.due_date}{['DUE','DRAFT'].includes(r.status)&&r.due_date<businessDate?' · Overdue':''}</p>}
  {['PUBLISHED','DRAFT'].includes(r.status)&&<p><a href={'/reports/'+r.id}>{r.status==='DRAFT'?'Preview draft':'View printable report'}</a></p>}
  {r.status==='DUE'&&<MutationForm operation="draftReport"><input type="hidden" name="report" value={r.id}/><button>Prepare draft</button></MutationForm>}{isManager&&r.status==='DRAFT'&&<MutationForm operation="publishReport"><input type="hidden" name="report" value={r.id}/><label>Delay explanation for the donor<textarea name="explanation" maxLength={2000}/></label><button>Publish report</button></MutationForm>}</article>)}</section>)}
 {section==='tasks'&&(worker&&<section id="tasks" className="card"><p className="eyebrow">FIELD WORK</p><h2>My tasks</h2>{tasks.length===0?<p className="muted">No tasks assigned yet.</p>:tasks.map(t=><article className="item" key={t.id}><h3>{t.title}</h3><p>{t.project} · Due {date(t.due_on)} · {t.progress}% verified</p><p>{t.description}</p><p>{t.target_description}</p><details><summary>Update progress</summary><ProgressForm task={t.id} initialKey={crypto.randomUUID()}/></details></article>)}</section>)}
 {section==='reviews'&&((lead||ops)&&<section id="reviews" className="card"><p className="eyebrow">VERIFICATION</p><h2>Review queue</h2>{reviews.length===0?<p className="muted">No submissions waiting for review.</p>:reviews.map(u=><article className="item" key={u.id}><h3>{u.title} <span className="badge">{u.claimed_pct}% claimed</span></h3><p>{u.project} · {u.note}</p>{u.blocker&&<p>Blocker: {u.blocker}</p>}<div>{u.evidence.map((e:{id:string;name:string})=><a key={e.id} href={`/api/evidence/${e.id}`} target="_blank">View evidence </a>)}</div><MutationForm operation="review"><input type="hidden" name="update" value={u.id}/><label>Return reason (required when returning)<input name="reason"/></label><label className="check"><input type="checkbox" name="visible"/> Make approved evidence donor-visible</label><div className="inline"><button name="decision" value="APPROVED">Approve</button><button name="decision" value="RETURNED" className="secondary">Return</button></div></MutationForm></article>)}</section>)}
 {section==='donors'&&<section className="card">
    <div className="sectionHead sectionHeadRow"><h2>Donor Accounts</h2>{isManager&&<DonorDialog executives={executives} />}</div>
    {!donors.length&&<p className="muted">No donor accounts match these filters.</p>}
    {donors.length>0 && <div className="tableWrap"><table className="dataTable"><thead><tr><th>Donor</th><th>Contact</th><th>Email</th><th>Relationship Executive</th>{isManager&&<th>Actions</th>}</tr></thead><tbody>
      {donors.map(d=><tr key={d.id}>
        <td><strong>{d.name}</strong></td>
        <td>{d.contact_name||'—'}</td>
        <td>{d.contact_email||'—'}</td>
        <td>{executives.find(x=>x.user_id===d.account_owner_id)?.name || 'Unassigned'}</td>
        {isManager&&<td className="tableActions">
          <DonorDialog executives={executives} donor={d} />
          <MutationForm operation="deleteDonor" className="inlineActionForm" confirmMessage="Remove this donor account? This only works if it has no linked records.">
            <input type="hidden" name="donor" value={d.id}/>
            <button type="submit" className="secondary dangerBtn smallAction">Remove</button>
          </MutationForm>
        </td>}
      </tr>)}
    </tbody></table></div>}
  </section>}
 {section==='team'&&<section className="card">
    <div className="sectionHead sectionHeadRow"><h2>Partnerships team</h2>{isManager&&<ExecutiveDialog />}</div>
    {!team.length&&<p className="muted">No active Partnership Executives.</p>}
    {team.length>0 && <div className="tableWrap"><table className="dataTable"><thead><tr><th>Executive</th><th>Email</th><th>Donor Accounts</th><th>Open Offers</th><th>Active Projects</th><th>Open Reports</th>{isManager&&<th>Actions</th>}</tr></thead><tbody>
      {team.map(person=><tr key={person.user_id}>
        <td><strong>{person.name}</strong></td>
        <td>{person.email||'—'}</td>
        <td>{person.accounts}</td><td>{person.requests}</td><td>{person.projects}</td><td>{person.reports}</td>
        {isManager&&<td className="tableActions">
          <ExecutiveDialog executive={person} />
          <MutationForm operation="deleteExecutive" className="inlineActionForm" confirmMessage="Remove this executive? They must have no linked donors/offers/projects.">
            <input type="hidden" name="user" value={person.user_id}/>
            <button type="submit" className="secondary dangerBtn smallAction">Remove</button>
          </MutationForm>
        </td>}
      </tr>)}
    </tbody></table></div>}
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
 {section==='overview'&&!worker&&<section className="card"><h2>Portfolio RAG Status</h2><div className="healthSummary">
   {healthCounts.map(({status,count})=><div key={status}><span className={'badge health-'+status.toLowerCase()}>{status}</span><strong>{count}</strong></div>)}
   </div><PortfolioHealth counts={healthCounts}/>{!donor&&<><h3>Action queue</h3>{projects.filter(p=>['RED','AMBER'].includes(p.health.status)).sort((a,b)=>a.health.status===b.health.status?0:a.health.status==='RED'?-1:1).map(p=><article className="item" key={p.id}><b>{p.title}</b><p>{p.health.reason}</p><p>{p.health.action} · Owner: {p.lead_name||'Operations'}</p></article>)}
   {!projects.some(p=>['RED','AMBER'].includes(p.health.status))&&<p className="muted">No risks in your project portfolio.</p>}
   </>}</section>}
 {section==='profile'&&<section className="card"><p className="eyebrow">ACCOUNT</p><h2>Your profile</h2><p><strong>Name:</strong> {identity?.name}</p><p><strong>Email:</strong> {identity?.email}</p><p><strong>Role:</strong> {me.role.replaceAll('_',' ')}</p>{worker&&<div className="fieldProfileActions"><SignOutButton/></div>}</section>}
 {Object.hasOwn(countBySection,section)&&section!=='requests'&&<ListPager section={section} query={search} status={appliedStatus} page={currentPage} count={countBySection[section]}/>}
 {section==='requests'&&<ListPager section={section} query={search} status={appliedStatus} page={currentPage} count={countBySection[section]} extra={{sector,owner,donor:donorFilter}}/>}
 </div></main></CollapsibleShell>
}

function DonorForm({executives,donor}:{executives:{user_id:string;name:string}[];donor?:{id:string;name:string;contact_name:string|null;contact_email:string|null;account_owner_id:string|null}}) {
 return <MutationForm operation="saveDonor" className="formgrid">
  <input type="hidden" name="donor" value={donor?.id||''}/>
  <label>Name<input name="name" defaultValue={donor?.name} required maxLength={150}/></label>
  <label>Contact<input name="contact" defaultValue={donor?.contact_name||''}/></label>
  <label>Email<input name="email" type="email" defaultValue={donor?.contact_email||''}/></label>
  <label>Relationship Executive<select name="owner" defaultValue={donor?.account_owner_id||''}>
   <option value="">Unassigned</option>
   {executives.map(e=><option key={e.user_id} value={e.user_id}>{e.name}</option>)}
  </select></label>
  <button>{donor?'Update donor':'Save donor'}</button>
 </MutationForm>;
}

function ExecutiveForm({executive}:{executive?:{user_id:string;name:string;email?:string|null}}) {
 return <MutationForm operation="saveExecutive" className="formgrid">
  <input type="hidden" name="user" value={executive?.user_id||''}/>
  <label>Name<input name="name" defaultValue={executive?.name||''} required maxLength={150}/></label>
  <label>Email<input name="email" type="email" defaultValue={executive?.email||''} required maxLength={254}/></label>
  {!executive && <label>Temporary password<input name="password" type="password" minLength={8} maxLength={128} required placeholder="Min 8 characters"/></label>}
  <button>{executive?'Update executive':'Create executive'}</button>
 </MutationForm>;
}


function InventoryForm({project}:{project?:any}) {
 return <MutationForm operation="saveProject" className="formgrid">
  <input type="hidden" name="project" value={project?.id||''}/>
  <label>Title<input name="title" required defaultValue={project?.title}/></label>
  <label>Sector<input name="vertical" required defaultValue={project?.vertical}/></label>
  <label>Site<input name="site" required defaultValue={project?.site}/></label>
  <label>District<input name="district" defaultValue={project?.district||''}/></label>
  <label>State<input name="state" defaultValue={project?.state||''}/></label>
  <label>Scope<textarea name="scope" required defaultValue={project?.scope||''}/></label>
  <label>Beneficiary target<input name="target" min="0" required type="number" defaultValue={project?.target_beneficiaries??0}/></label>
  <label>Estimated cost (INR)<input name="estimate" min="0.01" step="0.01" required type="number" defaultValue={project?.estimate_inr}/></label>
  <label>Availability<select name="status" defaultValue={project?.status||'DRAFT'}><option value="DRAFT">Draft</option><option value="READY">Ready for funding</option></select></label>
  <button>Save inventory project</button>
 </MutationForm>;
}
