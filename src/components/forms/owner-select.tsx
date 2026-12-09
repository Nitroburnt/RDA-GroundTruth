'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sendForm } from '@/components/forms/mutation-form';

export default function OwnerSelect({requestId, ownerId, executives}:{requestId:string; ownerId:string|null; executives:{user_id:string;name:string}[]}) {
  const router = useRouter();
  const [open,setOpen]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const selectRef = useRef<HTMLSelectElement>(null);

  async function save(value:string) {
    if(!value || pending) return;
    setPending(true); setError('');
    const body = new FormData();
    body.set('request', requestId);
    body.set('owner', value);
    const result = await sendForm('assignOwner', body);
    setPending(false);
    if(result.ok){ setOpen(false); router.refresh(); }
    else setError(result.message || 'Could not save.');
  }

  if(!open) return <button type="button" className="iconBtn" aria-label="Edit Relationship Executive" title="Edit Relationship Executive" onClick={()=>{setError(''); setOpen(true);}}>✎</button>;

  return <div className="ownerEdit" onKeyDown={(e)=>{ if(e.key==='Escape') setOpen(false); }}>
    <select ref={selectRef} className="ownerSelect" defaultValue={ownerId||''} disabled={pending} aria-label="Relationship Executive" autoFocus
      onChange={e=>save(e.target.value)}>
      <option value="" disabled>Select Executive</option>
      {executives.map(x=><option key={x.user_id} value={x.user_id}>{x.name}</option>)}
    </select>
    <button type="button" className="iconBtn ghostBtn" aria-label="Cancel" title="Cancel" onClick={()=>setOpen(false)} disabled={pending}>×</button>
    {pending && <span className="muted ownerSaving">Saving...</span>}
    {error && <span className="error ownerSaving" role="alert">{error}</span>}
  </div>;
}
