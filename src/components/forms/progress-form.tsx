'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { sendForm } from './mutation-form';

const MAX_BYTES = 5 * 1024 * 1024;
type Attachment = {file:File;preview:string};

function newKey() {
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;
  bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export default function ProgressForm({task,initialKey}:{task:string;initialKey:string}) {
  const [key,setKey]=useState(initialKey);
  return <ProgressEntry key={key} task={task} clientKey={key} again={()=>setKey(newKey())}/>;
}

function ProgressEntry({task,clientKey,again}:{task:string;clientKey:string;again:()=>void}) {
  const router=useRouter();
  const [pending,setPending]=useState(false);
  const [state,setState]=useState({message:'',ok:false});
  const [files,setFiles]=useState<Attachment[]>([]);
  const [validation,setValidation]=useState('');
  const attachments=useRef<Attachment[]>([]);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>attachments.current.forEach(file=>URL.revokeObjectURL(file.preview)),[]);

  function select(list:FileList|null) {
    const chosen=Array.from(list||[]);
    setValidation('');
    if (chosen.length>3 || chosen.some(file=>file.size>MAX_BYTES || !['image/jpeg','image/png','image/webp'].includes(file.type))) {
      setValidation('Choose up to three JPEG, PNG or WebP images, each at most 5 MB.');
      syncInput(attachments.current);
      return;
    }
    attachments.current.forEach(file=>URL.revokeObjectURL(file.preview));
    const next=chosen.map(file=>({file,preview:URL.createObjectURL(file)}));
    attachments.current=next;
    setFiles(next);
  }

  function syncInput(next:Attachment[]) {
    const transfer=new DataTransfer();
    next.forEach(attachment=>transfer.items.add(attachment.file));
    if(input.current) input.current.files=transfer.files;
  }

  function remove(index:number) {
    URL.revokeObjectURL(files[index].preview);
    const kept=files.filter((_,position)=>position!==index);
    attachments.current=kept;
    setFiles(kept);
    syncInput(kept);
    setValidation('');
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(pending)return;
    const data=new FormData(event.currentTarget);
    if(data.get('pct')==='100'&&!files.length){
      setValidation('Attach an image before claiming 100% completion.');
      input.current?.focus();
      return;
    }
    setValidation('');
    setPending(true);
    const result=await sendForm('submitProgress',data);
    setPending(false);
    setState(result);
    if(result.ok)router.refresh();
  }

  if(state.ok)return <div><p role="status" className="success">{state.message}</p>
    <button type="button" className="secondary" onClick={again}>Submit another update</button></div>;
  return <form action="/api/workflow/submitProgress" method="post" encType="multipart/form-data" onSubmit={submit} className="mutationForm">
    <fieldset disabled={pending} aria-busy={pending}>
      <input type="hidden" name="task" value={task}/>
      <input type="hidden" name="clientKey" value={clientKey}/>
      <label>Claimed completion %<input name="pct" type="number" min="0" max="100" required/></label>
      <label>Notes<textarea name="note" maxLength={2000} required/></label>
      <label>Blocker details<textarea name="blocker" maxLength={2000}/></label>
      <label>Photos (up to three, 5 MB each)<input ref={input} type="file" name="files" accept="image/jpeg,image/png,image/webp"
        capture="environment" multiple onChange={event=>select(event.target.files)}/></label>
      {files.map((file,index)=><div key={file.preview} className="filePreview">
        <Image unoptimized src={file.preview} alt="Selected evidence preview" width={64} height={64}/>
        <span>{file.file.name}</span><button className="secondary" type="button" onClick={()=>remove(index)}>Remove</button>
      </div>)}
      {(validation||state.message)&&<p role="alert" className="error">{validation||state.message}</p>}
      <button disabled={pending}>{pending?'Submitting…':'Submit for review'}</button>
    </fieldset>
  </form>;
}
