import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';
import type { ProgressSnapshot } from '@/services/reporting';
import PrintButton from '@/components/forms/print-button';

export default function ProgressReport({snapshot,mode,back,showTrace=false}:{
  snapshot:ProgressSnapshot;mode:'draft'|'published'|'live';back:{href:string;label:string};showTrace?:boolean;
}) {
  const s=snapshot;
  const title=mode==='draft'?'Draft preview':mode==='live'?'Live progress summary':'Published progress report';
  const publishedDay=s.publishedAt?new Date(s.publishedAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium'}):null;
  const liveDay=new Date().toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium'});
  return <main className="report">
    <div className="reportTools noPrint">
      <a className="reportLink reportBack" href={back.href}><ArrowLeft size={16} aria-hidden="true"/>{back.label}</a>
      {mode!=='draft'&&<PrintButton/>}
    </div>
    <p className="eyebrow">GroundTruth · {title}</p>
    <h1>{s.title}</h1><p>{s.period} · {s.donor}</p>
    {mode==='live'&&<p>Verified as of {liveDay}.</p>}
    {s.periodStart&&s.periodEnd&&<p>Reporting period: <time>{s.periodStart}</time> through <time>{s.periodEnd}</time></p>}
    {publishedDay&&<p>Published {publishedDay}</p>}
    <hr/>
    <h2>Project overview</h2><p>{s.scope}</p><p><b>Site:</b> {s.site} · <b>Planned beneficiaries:</b> {s.target??'Not specified'}</p>
    <p><b>Approved allocation:</b> {new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(s.allocated))}</p>
    <h2>Verified milestones</h2>
    {s.milestones.length>0?<table><thead><tr><th>Milestone</th><th>Due date</th><th>Verified</th></tr></thead><tbody>
      {s.milestones.map((m,index)=><tr key={index}><td>{m.title}</td><td>{m.due||'—'}</td><td>{Math.round(Number(m.progress))}%</td></tr>)}
    </tbody></table>:<p>No milestones have been set up yet.</p>}
    {s.delayExplanation&&<><h2>Delays and next steps</h2><p>{s.delayExplanation}</p></>}
    <h2>Approved evidence</h2>
    {s.evidence.length?s.evidence.map(e=><figure className="reportEvidence" key={e.id}>
      <Image unoptimized loading="eager" width={480} height={270} src={'/api/evidence/'+e.id} alt={e.file_name}/>
      <figcaption><a href={'/api/evidence/'+e.id}>{e.file_name}</a></figcaption>
    </figure>):<p>No donor-visible evidence in this period.</p>}
    {showTrace&&mode==='published'&&s.publishedBy&&<details className="noPrint"><summary>Publication record</summary>
      <p>Publisher account ID: <code>{s.publishedBy}</code></p>
      <p>Approved update IDs</p><ul>{s.approvedUpdateIds?.map(id=><li key={id}><code>{id}</code></li>)}</ul>
    </details>}
    <p className="muted">Synthetic demonstration data · Unaudited progress summary</p>
  </main>;
}
