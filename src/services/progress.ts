import { transaction } from '@/lib/transaction';
import { localStorage, MAX_IMAGE_BYTES } from '@/lib/storage/local';
import { pool } from '@/lib/db';
/** Actor must come from the authenticated session. Authorization and review happen together. */
export async function reviewProgress(id:string, actorId:string, decision:'APPROVED'|'RETURNED', reason:string, donorVisible:boolean) {
 if(decision==='RETURNED' && !reason.trim()) throw new Error('A return reason is required');
 const c=await pool.connect();
 try {
  await c.query('BEGIN');
  await c.query("SELECT set_config('impactbridge.actor',$1,true)",[actorId]);
  const result=await c.query(`SELECT u.*, t.assignee_id, m.project_id, p.lead_id, pr.role FROM progress_updates u JOIN tasks t ON t.id=u.task_id JOIN milestones m ON m.id=t.milestone_id JOIN projects p ON p.id=m.project_id JOIN profiles pr ON pr.user_id=$2 AND pr.active WHERE u.id=$1 AND p.status='ACTIVE' FOR UPDATE OF p,u,t`,[id,actorId]);
  const u=result.rows[0];
  if(!u || (u.role!=='OPERATIONS_MANAGER' && !(u.role==='TEAM_LEAD' && u.lead_id===actorId))) throw new Error('Submission not found');
  if(u.submitted_by===actorId || u.review_status!=='PENDING') throw new Error('Review is not permitted');
  if(decision==='APPROVED') {
   const prior=await c.query(`SELECT claimed_pct FROM progress_updates WHERE task_id=$1 AND review_status='APPROVED' ORDER BY reviewed_at DESC,id DESC LIMIT 1`,[u.task_id]);
   if(prior.rowCount && u.claimed_pct<prior.rows[0].claimed_pct) throw new Error('Progress cannot regress');
   if(u.claimed_pct===100){const ev=await c.query('SELECT 1 FROM evidence WHERE update_id=$1 LIMIT 1',[id]);if(!ev.rowCount) throw new Error('Completion requires evidence');}
   await c.query(`UPDATE tasks SET status=$1,blocker=$2,updated_at=now() WHERE id=$3`,[u.blocker?'BLOCKED':u.claimed_pct===100?'COMPLETED':u.claimed_pct>0?'IN_PROGRESS':'NOT_STARTED',u.blocker,u.task_id]);
   await c.query('UPDATE evidence SET donor_visible=$1 WHERE update_id=$2',[donorVisible,id]);
  }
  await c.query('UPDATE progress_updates SET review_status=$1,reviewed_by=$2,reviewed_at=now(),review_note=$3,updated_at=now() WHERE id=$4',[decision,actorId,reason,id]);
  await c.query(`INSERT INTO audit_events(actor_id,entity_type,entity_id,action) VALUES($1,'progress_update',$2,$3)`,[actorId,id,decision]);
  await c.query('COMMIT');
 } catch(e){await c.query('ROLLBACK');throw e} finally {c.release()}
}



type Claim = { actor:string; task:string; key:string; pct:number; note:string; blocker:string; files:File[] };

export async function submitClaim(claim: Claim) {
  if (claim.files.length>3 || (claim.pct===100 && claim.files.length===0)) {
    throw new Error('Use up to three images. A 100% claim requires evidence.');
  }
  if (claim.files.some(file=>file.size>MAX_IMAGE_BYTES)) throw new Error('Each image must be at most 5 MB.');
  if (claim.pct===100 && claim.blocker) throw new Error('Resolve the blocker before claiming completion.');
  const storageKeys:string[] = [];
  try {
    return await transaction(async client => {
      const task = await client.query(`SELECT t.id FROM tasks t JOIN milestones m ON m.id=t.milestone_id
        JOIN projects p ON p.id=m.project_id JOIN profiles me ON me.user_id=$2 AND me.role='FIELD_WORKER' AND me.active
        WHERE t.id=$1 AND t.assignee_id=me.user_id AND p.status='ACTIVE' FOR UPDATE OF p,t`, [claim.task,claim.actor]);
      if (!task.rowCount) throw new Error('The task is unavailable.');
      const prior = await client.query('SELECT id,task_id,submitted_by FROM progress_updates WHERE client_key=$1',[claim.key]);
      if (prior.rowCount) {
        if (prior.rows[0].task_id!==claim.task || prior.rows[0].submitted_by!==claim.actor) throw new Error('The retry key does not match this submission.');
        return prior.rows[0].id as string;
      }
      const update = await client.query(`INSERT INTO progress_updates(task_id,submitted_by,claimed_pct,note,blocker,client_key)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, [claim.task,claim.actor,claim.pct,claim.note,claim.blocker||null,claim.key]);
      const updateId = update.rows[0].id as string;
      for (const file of claim.files) {
        const key = await localStorage.put(new Uint8Array(await file.arrayBuffer()),file.type);
        storageKeys.push(key);
        await client.query(`INSERT INTO evidence(update_id,storage_key,file_name,mime_type,size_bytes)
          VALUES($1,$2,$3,$4,$5)`,[updateId,key,file.name.slice(0,255),file.type,file.size]);
      }
      return updateId;
    },claim.actor);
  } catch (error) {
    await Promise.allSettled(storageKeys.map(key=>localStorage.delete(key)));
    throw error;
  }
}
