import { transaction } from '@/lib/transaction';
import { pool } from '@/lib/db';

// The caller must derive actorId from an authenticated session, never request input.
export async function decideProposal(proposalId: string, actorId: string, decision: 'ACCEPTED'|'DECLINED') {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('impactbridge.actor',$1,true)",[actorId]);
    // Serialize decisions on the funding request first, then project, in a fixed order.
    const ids = await c.query('SELECT request_id, project_id FROM proposals WHERE id=$1', [proposalId]);
    if (!ids.rowCount) throw new Error('Proposal not found');
    const { request_id, project_id } = ids.rows[0];
    const request = await c.query(`SELECT r.*, p.user_id AS actor FROM funding_requests r JOIN profiles p ON p.donor_id=r.donor_id AND p.role='DONOR' AND p.active WHERE r.id=$1 AND p.user_id=$2 FOR UPDATE OF r`, [request_id,actorId]);
    if (!request.rowCount) throw new Error('Proposal not found');
    const project = await c.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE', [project_id]);
    const proposal = await c.query('SELECT * FROM proposals WHERE id=$1 FOR UPDATE', [proposalId]);
    const p=proposal.rows[0], r=request.rows[0], projectRow=project.rows[0];
    if (!p || p.status!=='SENT') throw new Error('Proposal is no longer pending');
    if (decision==='ACCEPTED') {
      if (r.status!=='OPEN' || !projectRow || projectRow.status!=='READY' || projectRow.donor_id) throw new Error('Project or request is no longer available');
      // Numeric comparison stays in PostgreSQL to avoid floating-point money errors.
      const budget=await c.query(`SELECT $1::numeric - COALESCE(sum(amount_inr),0) >= $2::numeric AS fits FROM proposals WHERE request_id=$3 AND status='ACCEPTED'`,[r.budget_inr,p.amount_inr,request_id]);
      if (!budget.rows[0].fits) throw new Error('Insufficient remaining budget');
      await c.query(`UPDATE projects SET donor_id=$1,request_id=$2,allocated_inr=$3,status='ACTIVE',partnership_owner_id=$5,updated_at=now() WHERE id=$4`,[r.donor_id,request_id,p.amount_inr,project_id,r.partnership_owner_id||p.sent_by]);
      await c.query(`UPDATE proposals SET status='WITHDRAWN',updated_at=now() WHERE project_id=$1 AND id<>$2 AND status='SENT'`,[project_id,proposalId]);
    }
    await c.query('UPDATE proposals SET status=$1,decision_by=$2,decision_at=now(),updated_at=now() WHERE id=$3',[decision,actorId,proposalId]);
    await c.query(`INSERT INTO audit_events(actor_id,entity_type,entity_id,action) VALUES ($1,'proposal',$2,$3)`,[actorId,proposalId,decision]);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}


// Both the candidate list and proposal creation apply this predicate.
export const fundingProjectFit = `
  p.status='READY' AND p.donor_id IS NULL
  AND (r.preferred_vertical IS NULL OR lower(r.preferred_vertical)=lower(p.vertical))
  AND (r.preferred_location IS NULL OR r.preferred_location='' OR p.site ILIKE '%'||r.preferred_location||'%' OR p.district ILIKE '%'||r.preferred_location||'%' OR p.state ILIKE '%'||r.preferred_location||'%' OR r.preferred_location ILIKE '%'||p.site||'%')
  AND (p.assessment_id IS NULL OR EXISTS(SELECT 1 FROM assessments a WHERE a.id=p.assessment_id AND a.request_id=r.id))
  AND p.estimate_inr <= r.budget_inr-COALESCE(
    (SELECT sum(amount_inr) FROM proposals WHERE request_id=r.id AND status='ACCEPTED'),0)
  AND NOT EXISTS (SELECT 1 FROM proposals WHERE request_id=r.id AND project_id=p.id AND status='SENT')`;

export async function sendProposal(requestId: string, projectId: string, actor: string) {
  return transaction(async client => {
    const request = await client.query(`SELECT r.id FROM funding_requests r JOIN profiles me ON me.user_id=$2 AND me.active
      WHERE r.id=$1 AND r.status='OPEN' AND (me.role='PARTNERSHIP_MANAGER' OR
      (me.role='PARTNERSHIP_EXEC' AND r.partnership_owner_id=me.user_id)) FOR UPDATE OF r`, [requestId,actor]);
    if (!request.rowCount) throw new Error('The funding offer is unavailable.');
    await client.query('SELECT id FROM projects WHERE id=$1 FOR UPDATE',[projectId]);
    const sent = await client.query(`INSERT INTO proposals(request_id,project_id,amount_inr,scope_snapshot,sent_by)
      SELECT r.id,p.id,p.estimate_inr,jsonb_build_object('title',p.title,'site',p.site,'scope',p.scope,
        'target',p.target_beneficiaries,'start',p.start_on,'due',p.due_on,'vertical',p.vertical),$3
      FROM funding_requests r CROSS JOIN projects p
      WHERE r.id=$1 AND p.id=$2 AND ${fundingProjectFit}
      RETURNING id`,[requestId,projectId,actor]);
    if (!sent.rowCount) throw new Error('The project no longer matches the available budget or already has a pending proposal.');
    return sent.rows[0].id as string;
  },actor);
}

