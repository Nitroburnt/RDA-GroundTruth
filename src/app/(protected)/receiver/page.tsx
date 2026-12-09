import { CircleUserRound, Clock3, FolderCheck, FolderOpen, House, IndianRupee } from 'lucide-react';
import { notFound, redirect } from 'next/navigation';
import Refresh from '@/app/refresh';
import { BarComparisonCard, DonutChartCard } from '@/components/charts/dashboard-charts';
import CollapsibleShell from '@/components/layout/collapsible-shell';
import PortalLink from '@/components/layout/portal-link';
import SignOutButton from '@/components/layout/sign-out-button';
import ThemeToggle from '@/components/layout/theme-toggle';
import { deliveryDate, deliveryMoney, deliveryTime } from '@/lib/delivery-display';
import { currentProfile, portal } from '@/lib/session';
import { pageNumber } from '@/lib/portal-pagination';
import { receiverDashboard, receiverIdPattern, receiverProjectPageSize, type ReceiverProject } from '@/services/receivers';

const navigation = [
  {id:'overview',label:'Overview',Icon:House},
  {id:'projects',label:'Projects',Icon:FolderOpen},
  {id:'profile',label:'Profile',Icon:CircleUserRound},
];

function ProjectSummary({project}: {project:ReceiverProject}) {
  const location = [...new Set([project.site,project.district,project.state].filter(Boolean))].join(', ');
  return <>
    <p>{project.vertical} · {location}</p>
    {project.scope && <p>{project.scope}</p>}
    <dl className="deliveryFacts">
      <div><dt>Planned start</dt><dd>{project.start_date ? deliveryDate(project.start_date) : 'Not set'}</dd></div>
      <div><dt>Planned finish</dt><dd>{project.due_date ? deliveryDate(project.due_date) : 'Not set'}</dd></div>
      {project.target_beneficiaries!==null && <div><dt>Beneficiary target</dt><dd>{project.target_beneficiaries.toLocaleString('en-IN')}</dd></div>}
      <div><dt>Recorded spend</dt><dd>{deliveryMoney(project.spent_inr)}</dd></div>
      <div><dt>Logged work</dt><dd>{deliveryTime(project.work_minutes)}</dd></div>
    </dl>
    {project.verified_pct===null ? <p>No milestones planned.</p> : <>
      <div className="progress" role="progressbar" aria-label="Verified project progress" aria-valuenow={project.verified_pct}><span style={{width:`${project.verified_pct}%`}}/></div>
      <p>{project.verified_pct}% verified</p>
    </>}
  </>;
}

export default async function Page({searchParams}: {searchParams:Promise<{section?:string;project?:string;page?:string}>}) {
  const profile = await currentProfile();
  if (profile.role!=='RECEIVER') redirect(portal(profile.role));
  const params = await searchParams;
  const section = params.section ?? 'overview';
  if (!navigation.some(item=>item.id===section)) redirect('/receiver');
  const projectId = section==='projects' ? params.project : undefined;
  if (projectId!==undefined && !receiverIdPattern.test(projectId)) notFound();
  const page = pageNumber(params.page);
  const dashboard = await receiverDashboard(profile.user_id,section,projectId,page);
  if (!dashboard || (projectId && !dashboard.detail)) notFound();
  const {organization,totals,projects,detail} = dashboard;
  const title = detail?.project.title ?? (section==='overview' ? organization.name : navigation.find(item=>item.id===section)?.label);
  const projectHref = `/receiver?section=projects${detail ? `&project=${detail.project.id}` : ''}`;
  const lastPage = Math.max(1,Math.ceil(totals.projects/receiverProjectPageSize));
  if (section==='projects' && ((!detail && page>lastPage) || (detail && page>1 && !detail.entries.length))) redirect(projectHref);

  return <CollapsibleShell hasMobileBottomNav sidebar={<>
    <div className="sidebarNavigation"><div className="brand"><span className="mark" aria-hidden="true">✳</span> ImpactBridge</div>
      <p className="sideLabel">WORKSPACE</p>
      {navigation.filter(item=>item.id!=='profile').map(item=><PortalLink key={item.id} href={`/receiver?section=${item.id}`} className={section===item.id ? 'navActive' : undefined} aria-current={section===item.id ? 'page' : undefined}>{item.label}</PortalLink>)}
    </div>
    <div className="sideFoot"><PortalLink href="/receiver?section=profile" className={`profileLink${section==='profile' ? ' navActive' : ''}`} aria-current={section==='profile' ? 'page' : undefined}><CircleUserRound size={20} aria-hidden="true"/> Profile</PortalLink><SignOutButton/></div>
  </>}>
    <nav className="fieldNav receiverNav" aria-label="Receiver navigation">
      {navigation.map(({id,label,Icon})=><PortalLink key={id} href={`/receiver?section=${id}`} aria-current={section===id ? 'page' : undefined}><Icon size={19} aria-hidden="true"/>{label}</PortalLink>)}
    </nav>
    {section!=='profile' && <Refresh/>}
    <main className="content"><header><ThemeToggle/></header>
      <div className="pageHead"><div><p className="eyebrow">RECEIVER PORTAL</p><h1>{title}</h1>
        {section==='overview' && organization.description && <p className="muted">{organization.description}</p>}
      </div></div>
      <div className="workspace">
        {section==='overview' && <>
          <div className="stats receiverStats">
            <div><div className="statHead"><small>PROJECTS</small><span className="statIcon" aria-hidden="true"><FolderCheck size={15}/></span></div><strong>{totals.projects}</strong><p className="statSub">{totals.active} active · {Math.max(0, totals.projects - totals.active)} completed</p></div>
            <div><div className="statHead"><small>RECORDED SPEND</small><span className="statIcon" aria-hidden="true"><IndianRupee size={15}/></span></div><strong>{deliveryMoney(totals.spent_inr)}</strong><p className="statSub">Across all projects</p></div>
            <div><div className="statHead"><small>LOGGED WORK</small><span className="statIcon" aria-hidden="true"><Clock3 size={15}/></span></div><strong>{deliveryTime(totals.work_minutes)}</strong><p className="statSub">Verified delivery log</p></div>
          </div>
          {projects.length > 0 && (
            <div className="dashboardGrid">
              <DonutChartCard
                eyebrow="DELIVERY MIX"
                title="Projects by status"
                subtitle="Active vs. completed programs at your organization"
                centerValue={String(totals.projects)}
                centerLabel="Projects"
                slices={[
                  { label: 'Active', value: totals.active, color: 'var(--chart-green)' },
                  { label: 'Completed', value: Math.max(0, totals.projects - totals.active), color: 'var(--chart-indigo)' },
                ]}
              />
              <BarComparisonCard
                eyebrow="VERIFIED PROGRESS"
                title="Progress by project"
                subtitle="Approved milestone completion (%)"
                maxValue={100}
                items={projects.map(project => ({
                  label: project.title.length > 22 ? `${project.title.slice(0, 21)}…` : project.title,
                  value: Number(project.verified_pct ?? 0),
                  displayValue: `${project.verified_pct ?? 0}% verified`,
                  color: project.status === 'COMPLETED' ? 'var(--chart-indigo)' : 'var(--chart-green)',
                }))}
              />
            </div>
          )}
        </>}
        {(section==='overview' || (section==='projects' && !detail)) && <section className="card">
          {section==='overview' && <h2>Recent projects</h2>}
          {projects.length===0 ? <p className="muted">Your organization has no active or completed projects yet.</p> :
            <div className="grid">{projects.map(project=><article className="item" key={project.id}>
              <div className="itemTop"><h3>{project.title}</h3><span className="badge">{project.status}</span></div>
              <ProjectSummary project={project}/>
              <PortalLink href={`/receiver?section=projects&project=${project.id}`}>View project details<span className="srOnly"> for {project.title}</span></PortalLink>
            </article>)}</div>}
          {section==='overview' && totals.projects>projects.length && <p><PortalLink href="/receiver?section=projects">View all projects</PortalLink></p>}
        </section>}
        {detail && <>
          <p><PortalLink href="/receiver?section=projects">Back to projects</PortalLink></p>
          <section className="card"><div className="itemTop"><h2>Project summary</h2><span className="badge">{detail.project.status}</span></div><ProjectSummary project={detail.project}/></section>
          <section className="card"><h2>Project Line Items (Milestones)</h2>
            {detail.milestones.length===0 && <p className="muted">No milestones planned.</p>}
            {detail.milestones.map(milestone=>{
              const pct = Math.max(0, Math.min(100, Number(milestone.verified_pct || 0)));
              return <article key={milestone.id} className="item"><h3>{milestone.title}</h3>
              <p>{milestone.due_date ? `Due ${deliveryDate(milestone.due_date)} · ` : ''}{pct}% verified</p>
              <div className="milestoneMeta"><div className="progress" role="progressbar" aria-label={`${milestone.title} verified progress`} aria-valuenow={pct}><span style={{width:`${pct}%`}}/></div></div>
            </article>;
            })}
          </section>
          <section className="card"><h2>Spending and work log</h2>
            {detail.entries.length===0 && <p className="muted">Operations has not recorded any spending or work time for this project yet.</p>}
            {detail.entries.map(entry=><article key={entry.id} className="item"><h3>{entry.description}</h3>
              <p>{deliveryDate(entry.entry_day)}{Number(entry.spent_inr)>0 && ` · ${deliveryMoney(entry.spent_inr)} spent`}{entry.work_minutes>0 && ` · ${deliveryTime(entry.work_minutes)} logged`}</p>
            </article>)}
            {(page>1 || detail.hasMore) && <Pagination href={projectHref} page={page} hasNext={detail.hasMore}/>}
          </section>
        </>}
        {section==='projects' && !detail && lastPage>1 && <Pagination href={projectHref} page={page} hasNext={page<lastPage}/>}
        {section==='profile' && <section className="card"><h2>{organization.name}</h2>
          <dl className="deliveryFacts"><div><dt>Account name</dt><dd>{organization.account_name}</dd></div><div><dt>Email</dt><dd>{organization.email}</dd></div>
            <div><dt>Organization type</dt><dd className="receiverOrgType">{organization.organization_type.toLowerCase()}</dd></div>
            {organization.location && <div><dt>Location</dt><dd>{organization.location}</dd></div>}
          </dl>
          <div className="fieldProfileActions"><SignOutButton/></div>
        </section>}
      </div>
    </main>
  </CollapsibleShell>;
}

function Pagination({href,page,hasNext}: {href:string;page:number;hasNext:boolean}) {
  return <nav className="paging" aria-label="Pagination">
    {page>1 && <PortalLink href={`${href}&page=${page-1}`}>Previous</PortalLink>}
    <span>Page {page}</span>
    {hasNext && <PortalLink href={`${href}&page=${page+1}`}>Next</PortalLink>}
  </nav>;
}

