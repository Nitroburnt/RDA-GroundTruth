import { notFound } from 'next/navigation';
import { z } from 'zod';
import { currentProfile } from '@/lib/session';
import { transaction } from '@/lib/transaction';
import { currentProgress } from '@/services/reporting';
import ProgressReport from '@/components/reports/progress-report';

export const dynamic='force-dynamic';

export default async function Summary({params}:{params:Promise<{id:string}>}) {
  const me=await currentProfile();
  const id=z.uuid().safeParse((await params).id);
  if(!id.success||me.role!=='DONOR'||!me.donor_id)notFound();
  const donorId=me.donor_id;
  const result=await transaction(client=>currentProgress(client,id.data,donorId),undefined,true);
  if(!result)notFound();
  return <ProgressReport snapshot={result} mode="live" back={{href:'/donor?section=projects',label:'Back to projects'}}/>;
}
