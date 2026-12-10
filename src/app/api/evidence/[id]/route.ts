import { auth } from '@/lib/auth';
import { pool } from '@/lib/db';
import { localStorage } from '@/lib/storage/local';
import { z } from 'zod';
import { headers } from 'next/headers';
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 const session=await auth.api.getSession({headers:await headers()});if(!session)return new Response(null,{status:401});const {id}=await params;
 if(!z.uuid().safeParse(id).success)return new Response(null,{status:404});
 const q=await pool.query(`SELECT e.storage_key,e.mime_type FROM evidence e JOIN progress_updates u ON u.id=e.update_id JOIN tasks t ON t.id=u.task_id JOIN milestones m ON m.id=t.milestone_id JOIN projects p ON p.id=m.project_id LEFT JOIN donors d ON d.id=p.donor_id JOIN profiles me ON me.user_id=$2 AND me.active WHERE e.id=$1 AND (me.role='OPERATIONS_MANAGER' OR (me.role='TEAM_LEAD' AND p.lead_id=me.user_id) OR (me.role='FIELD_WORKER' AND u.submitted_by=me.user_id) OR (me.role='DONOR' AND p.donor_id=me.donor_id AND u.review_status='APPROVED' AND e.donor_visible) OR (me.role='PARTNERSHIP_MANAGER' AND u.review_status='APPROVED') OR (me.role='PARTNERSHIP_EXEC' AND d.account_owner_id=me.user_id AND u.review_status='APPROVED'))`,[id,session.user.id]);
 if(!q.rowCount)return new Response(null,{status:404});try{const bytes=await localStorage.get(q.rows[0].storage_key);return new Response(bytes,{headers:{'Content-Type':q.rows[0].mime_type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}})}catch{return new Response(null,{status:404})}
}
