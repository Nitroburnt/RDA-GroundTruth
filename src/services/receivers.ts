import { transaction } from '@/lib/transaction';

export type ReceiverOrganization = {
  id: string;
  name: string;
  organization_type: string;
  location: string | null;
  description: string | null;
};

export type DeliveryEntry = {
  id: string;
  entry_day: string;
  description: string;
  spent_inr: string;
  work_minutes: number;
};

export type ReceiverProject = {
  id: string;
  title: string;
  vertical: string;
  site: string;
  district: string | null;
  state: string | null;
  scope: string | null;
  status: 'ACTIVE' | 'COMPLETED';
  target_beneficiaries: number | null;
  start_date: string | null;
  due_date: string | null;
  verified_pct: number | null;
  spent_inr: string | null;
  work_minutes: string | null;
};

type Milestone = {
  id: string;
  title: string;
  due_date: string | null;
  verified_pct: string;
};

export const receiverOrganizationTypes = ['COMPANY','INSTITUTION','NONPROFIT','OTHER'] as const;
export const receiverLedgerPageSize = 20;
export const receiverProjectPageSize = 8;
export const receiverIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function receiverDashboard(userId: string, section: string, projectId: string | undefined, page: number) {
  return transaction(async client => {
    const result = await client.query<ReceiverOrganization & { account_name: string; email: string }>(`SELECT o.id,o.name,o.organization_type,o.location,o.description,u.name AS account_name,u.email
      FROM profiles pf JOIN receiver_organizations o ON o.id=pf.receiver_id JOIN "user" u ON u.id=pf.user_id
      WHERE pf.user_id=$1 AND pf.role='RECEIVER' AND pf.active`,[userId]);
    const organization = result.rows[0];
    if (!organization) return null;

    const totals = (await client.query<{ projects: number; active: number; spent_inr: string | null; work_minutes: string | null }>(`
      SELECT count(*)::int AS projects,count(*) FILTER(WHERE p.status='ACTIVE')::int AS active,
        sum(d.spent_inr) AS spent_inr,sum(d.work_minutes) AS work_minutes
      FROM projects p
      LEFT JOIN LATERAL (SELECT sum(e.spent_inr) FILTER (WHERE e.spent_inr>0) AS spent_inr,
        sum(e.work_minutes) FILTER (WHERE e.work_minutes>0) AS work_minutes
        FROM project_delivery_entries e WHERE e.project_id=p.id AND e.voided_at IS NULL) d ON true
      WHERE p.receiver_id=$1 AND p.status IN ('ACTIVE','COMPLETED')`,[organization.id])).rows[0];

    const offset = (page-1)*receiverProjectPageSize;
    const projects = section==='profile' ? [] : (await client.query<ReceiverProject>(`SELECT p.id,p.title,p.vertical,p.site,p.district,p.state,p.scope,p.status,p.target_beneficiaries,
        p.start_on::text AS start_date,p.due_on::text AS due_date,m.verified_pct,d.spent_inr,d.work_minutes
      FROM projects p
      LEFT JOIN LATERAL (SELECT round(sum(m.weight*m.verified_pct)/NULLIF(sum(m.weight),0))::int AS verified_pct
        FROM verified_milestones m WHERE m.project_id=p.id) m ON true
      LEFT JOIN LATERAL (SELECT sum(e.spent_inr) FILTER (WHERE e.spent_inr>0) AS spent_inr,
        sum(e.work_minutes) FILTER (WHERE e.work_minutes>0) AS work_minutes
        FROM project_delivery_entries e WHERE e.project_id=p.id AND e.voided_at IS NULL) d ON true
      WHERE p.receiver_id=$1 AND p.status IN ('ACTIVE','COMPLETED') AND ($2::uuid IS NULL OR p.id=$2)
      ORDER BY (p.status='ACTIVE') DESC,p.created_at DESC,p.id LIMIT $3 OFFSET $4`,
    [organization.id,projectId||null,section==='overview'?3:receiverProjectPageSize,projectId||section==='overview'?0:offset])).rows;

    const project = projectId ? projects[0] : undefined;
    if (!project) return {organization,totals,projects};

    const milestones = (await client.query<Milestone>(`SELECT id,title,due_on::text AS due_date,round(verified_pct)::text AS verified_pct
      FROM verified_milestones WHERE project_id=$1 ORDER BY sort_order,due_on NULLS LAST,id`,[project.id])).rows;
    const entries = (await client.query<DeliveryEntry>(`SELECT id,entry_on::text AS entry_day,description,spent_inr,work_minutes
      FROM project_delivery_entries WHERE project_id=$1 AND voided_at IS NULL
      ORDER BY entry_on DESC,created_at DESC,id LIMIT $2 OFFSET $3`,
    [project.id,receiverLedgerPageSize+1,(page-1)*receiverLedgerPageSize])).rows;
    return {organization,totals,projects,detail:{project,milestones,entries:entries.slice(0,receiverLedgerPageSize),hasMore:entries.length>receiverLedgerPageSize}};
  },undefined,true);
}
