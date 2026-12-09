import { notFound, redirect } from 'next/navigation';
import PortalLink from '@/components/layout/portal-link';
import { pool } from '@/lib/db';
import { deliveryDate, deliveryMoney, deliveryTime } from '@/lib/delivery-display';
import { receiverIdPattern, receiverLedgerPageSize, receiverOrganizationTypes, type DeliveryEntry, type ReceiverOrganization } from '@/services/receivers';
import MutationForm from './mutation-form';

function OrganizationForm({organization}: {organization?:ReceiverOrganization}) {
  return <MutationForm operation="saveReceiverOrganization" className="formgrid receiverForm">
    {organization && <input type="hidden" name="receiver" value={organization.id}/>}
    <label>Organization name<input name="name" minLength={2} maxLength={150} defaultValue={organization?.name} required/></label>
    <label>Organization type<select name="type" defaultValue={organization?.organization_type ?? 'INSTITUTION'}>
      {receiverOrganizationTypes.map(type=><option key={type} value={type}>{type[0]+type.slice(1).toLowerCase()}</option>)}
    </select></label>
    <label>Location<input name="location" maxLength={150} defaultValue={organization?.location ?? ''}/></label>
    <label className="receiverWide">Description shared with receivers<textarea name="description" rows={3} maxLength={2000} defaultValue={organization?.description ?? ''}/></label>
    <button>Save organization</button>
  </MutationForm>;
}

export async function ReceiverOrganizations() {
  const {rows} = await pool.query<ReceiverOrganization & {project_count:number}>(`SELECT o.id,o.name,o.organization_type,o.location,o.description,
      (SELECT count(*)::int FROM projects WHERE receiver_id=o.id) AS project_count
    FROM receiver_organizations o ORDER BY lower(o.name),o.id`);

  return <>
    <section className="card"><h2>Add a receiver organization</h2><OrganizationForm/></section>
    <section className="card"><h2>Receiver organizations</h2>
      {!rows.length && <p className="muted">No receiver organizations yet.</p>}
      {rows.map(organization=><article className="item" key={organization.id}>
        <h3>{organization.name}</h3><p>{organization.location && `${organization.location} · `}{organization.project_count} linked projects</p>
        {organization.description && <p>{organization.description}</p>}
        <details><summary>Edit organization</summary><OrganizationForm organization={organization}/></details>
      </article>)}
    </section>
  </>;
}

export async function ProjectDelivery({id,page,businessDate}: {id?:string;page:number;businessDate:string}) {
  if (!id || !receiverIdPattern.test(id)) notFound();
  const {rows:[project]} = await pool.query<{id:string;title:string;status:string;receiver_id:string|null;receiver_name:string|null}>(`
    SELECT p.id,p.title,p.status,p.receiver_id,o.name AS receiver_name
    FROM projects p LEFT JOIN receiver_organizations o ON o.id=p.receiver_id WHERE p.id=$1 AND p.status<>'CANCELLED'`,[id]);
  if (!project) notFound();
  const canAssign = !project.receiver_id || ['DRAFT','READY'].includes(project.status);
  const canRecord = !!project.receiver_id && ['ACTIVE','COMPLETED'].includes(project.status);
  const [organizations,ledger] = await Promise.all([
    canAssign ? pool.query<{id:string;name:string}>('SELECT id,name FROM receiver_organizations ORDER BY lower(name),id') : null,
    canRecord ? pool.query<DeliveryEntry & {void_reason:string|null}>(`SELECT id,entry_on::text AS entry_day,description,spent_inr,work_minutes,void_reason
      FROM project_delivery_entries WHERE project_id=$1 ORDER BY entry_on DESC,created_at DESC,id LIMIT $2 OFFSET $3`,
    [project.id,receiverLedgerPageSize+1,(page-1)*receiverLedgerPageSize]) : null,
  ]);
  const href = `/operations?section=delivery&match=${project.id}`;
  if (page>1 && !ledger?.rows.length) redirect(href);

  return <>
    <p><PortalLink href="/operations?section=projects">Back to projects</PortalLink></p>
    <section className="card"><h2>{project.title}</h2>
      <p>Receiver organization: <strong>{project.receiver_name ?? 'Unassigned'}</strong></p>
      {canAssign && (organizations?.rows.length ? <MutationForm operation="assignReceiver" className="formgrid filterToolbar">
        <input type="hidden" name="project" value={project.id}/>
        <label>Receiver organization<select name="receiver" required defaultValue={project.receiver_id ?? ''}>
          <option value="" disabled>Select an organization</option>
          {organizations.rows.map(organization=><option key={organization.id} value={organization.id}>{organization.name}</option>)}
        </select></label><button>Assign receiver</button>
      </MutationForm> : <p><PortalLink href="/operations?section=receivers">Add a receiver organization</PortalLink> first.</p>)}
      {project.receiver_id && canAssign && <p className="muted">The assignment locks when the project becomes active.</p>}
    </section>
    {canRecord && <>
      <section className="card"><h2>Record spending or work time</h2>
        <p className="muted">Enter actual spending, work time, or both. The receiver can see the description and amounts.</p>
        <MutationForm operation="recordDeliveryEntry" className="formgrid receiverForm" resetOnSuccess>
          <input type="hidden" name="project" value={project.id}/><input type="hidden" name="entry" value={crypto.randomUUID()}/>
          <label>Date<input name="day" type="date" max={businessDate} defaultValue={businessDate} required/></label>
          <label>Amount spent (INR)<input name="spent" type="number" min="0" max="999999999999.99" step="0.01"/></label>
          <label>Work time (minutes)<input name="minutes" type="number" min="0" max="2147483647" step="1"/></label>
          <label className="receiverWide">Description<textarea name="description" minLength={2} maxLength={500} rows={3} required/></label>
          <button>Record entry</button>
        </MutationForm>
      </section>
      <section className="card"><h2>Delivery entries</h2>
        {!ledger?.rows.length && <p className="muted">No entries recorded.</p>}
        {ledger?.rows.slice(0,receiverLedgerPageSize).map(entry=><article className="item" key={entry.id}>
          <h3>{entry.description}</h3>
          <p>{deliveryDate(entry.entry_day)}{Number(entry.spent_inr)>0 && ` · ${deliveryMoney(entry.spent_inr)} spent`}{entry.work_minutes>0 && ` · ${deliveryTime(entry.work_minutes)} logged`}</p>
          {entry.void_reason ? <p><strong>Voided</strong> · {entry.void_reason}</p> : <details><summary>Correct this entry</summary>
            <MutationForm operation="voidDeliveryEntry">
              <input type="hidden" name="entry" value={entry.id}/><input type="hidden" name="project" value={project.id}/>
              <label>Reason for voiding<input name="reason" minLength={2} maxLength={500} required/></label><button className="secondary">Void entry</button>
            </MutationForm>
          </details>}
        </article>)}
        {ledger && (page>1 || ledger.rows.length>receiverLedgerPageSize) && <nav className="paging" aria-label="Delivery entries">
          {page>1 && <PortalLink href={`${href}&page=${page-1}`}>Previous</PortalLink>}<span>Page {page}</span>
          {ledger.rows.length>receiverLedgerPageSize && <PortalLink href={`${href}&page=${page+1}`}>Next</PortalLink>}
        </nav>}
      </section>
    </>}
    {!canRecord && <p className="muted">Spending and work can be logged once an active or completed project has a receiver.</p>}
  </>;
}
