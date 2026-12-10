import { currentProfile, portal } from '@/lib/session';
import { transaction } from '@/lib/transaction';
import { reportSnapshot } from '@/services/reporting';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import ProgressReport from '@/components/reports/progress-report';

export const dynamic = 'force-dynamic';

export default async function Report({params}:{params:Promise<{id:string}>}) {
  const me = await currentProfile();
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  const result = await transaction(async client => {
    const report = await client.query(`SELECT r.status,r.snapshot FROM reports r JOIN projects p ON p.id=r.project_id
      LEFT JOIN donors d ON d.id=p.donor_id
      WHERE r.id=$1 AND r.status IN ('DRAFT','PUBLISHED') AND
      (($2='DONOR' AND p.donor_id=$3 AND r.status='PUBLISHED') OR $2='PARTNERSHIP_MANAGER' OR
        ($2='PARTNERSHIP_EXEC' AND d.account_owner_id=$4))`,[parsed.data,me.role,me.donor_id,me.user_id]);
    const row = report.rows[0];
    if (!row) return null;
    const draft = row.status==='DRAFT';
    return {draft,snapshot:draft ? await reportSnapshot(client,parsed.data) : row.snapshot};
  },undefined,true);
  if (!result?.snapshot) notFound();
  const {snapshot:s,draft} = result;
  return <ProgressReport snapshot={s} mode={draft?'draft':'published'}
    back={{href:portal(me.role)+'?section=reports',label:'Back to reports'}} showTrace={me.role!=='DONOR'}/>;
}
