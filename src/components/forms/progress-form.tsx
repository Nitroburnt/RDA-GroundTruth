'use client';

import Image from 'next/image';
import { ImagePlus } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { sendForm } from './mutation-form';
import EvidenceCamera from './evidence-camera';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS = 3;
const PHOTO_TYPES = ['image/jpeg','image/png','image/webp'];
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
  const photoId=useId();
  const attachments=useRef<Attachment[]>([]);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>attachments.current.forEach(file=>URL.revokeObjectURL(file.preview)),[]);

  function addPhotos(chosen:File[]) {
    if(!chosen.length)return;
    setValidation('');
    if (attachments.current.length+chosen.length>MAX_PHOTOS || chosen.some(file=>file.size>MAX_BYTES || !PHOTO_TYPES.includes(file.type))) {
      setValidation('Choose up to three JPEG, PNG or WebP images, each at most 5 MB.');
      return;
    }
    const next=[...attachments.current,...chosen.map(file=>({file,preview:URL.createObjectURL(file)}))];
    attachments.current=next;
    setFiles(next);
  }

  function remove(index:number) {
    URL.revokeObjectURL(files[index].preview);
    const kept=files.filter((_,position)=>position!==index);
    attachments.current=kept;
    setFiles(kept);
    setValidation('');
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(pending)return;
    const data=new FormData(event.currentTarget);
    if(data.get('pct')==='100'&&!attachments.current.length){
      setValidation('Attach an image before claiming 100% completion.');
      input.current?.focus();
      return;
    }
    data.delete('files');
    attachments.current.forEach(({file})=>data.append('files',file));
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
      <div className="photoPicker">
        <div className="photoPickerLabel"><ImagePlus size={19} aria-hidden="true"/> Evidence photos</div>
        <p className="photoPickerHelp" id={photoId+'-help'}>
          Up to 3 JPEG, PNG, or WebP photos, 5 MB each. A 100% claim requires a photo.
        </p>
        <div className="photoPickerActions">
          <input className="srOnly photoPickerInput" ref={input} id={photoId} type="file" name="files"
            accept={PHOTO_TYPES.join(',')} multiple aria-invalid={validation?true:undefined}
            aria-describedby={photoId+'-help'+(validation?' '+photoId+'-error':'')}
            onChange={event=>{
              addPhotos(Array.from(event.currentTarget.files||[]));
              event.currentTarget.value='';
            }}/>
          <label className="chooseEvidenceFiles" htmlFor={photoId}>Choose files</label>
          <EvidenceCamera disabled={files.length>=MAX_PHOTOS} accept={PHOTO_TYPES.join(',')} onPhoto={photo=>addPhotos([photo])}/>
        </div>
        {files.map((file,index)=><div key={file.preview} className="filePreview">
          <Image unoptimized src={file.preview} alt="" width={64} height={64}/>
          <span>{file.file.name}</span>
          <button className="secondary" type="button" aria-label={'Remove '+file.file.name} onClick={()=>remove(index)}>Remove</button>
        </div>)}
        {validation&&<p role="alert" className="error" id={photoId+'-error'}>{validation}</p>}
      </div>
      {!validation&&state.message&&<p role="alert" className="error">{state.message}</p>}
      <button disabled={pending}>{pending?'Submitting…':'Submit for review'}</button>
    </fieldset>
  </form>;
}
