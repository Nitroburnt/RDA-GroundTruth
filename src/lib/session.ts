import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { pool } from '@/lib/db';
export async function currentProfile() {
 const session=await auth.api.getSession({headers:await headers()});
 if (!session) redirect('/login');
 const result=await pool.query('SELECT user_id, role, donor_id FROM profiles WHERE user_id=$1 AND active=true',[session.user.id]);
 if (!result.rowCount) redirect('/login?inactive=1');
 return result.rows[0] as { user_id:string; role:string; donor_id:string|null };
}
export function portal(role:string) {
 if (role==='RECEIVER') return '/receiver';
 return role==='DONOR' ? '/donor' : role.startsWith('PARTNERSHIP_') ? '/partnerships' : '/operations';
}
