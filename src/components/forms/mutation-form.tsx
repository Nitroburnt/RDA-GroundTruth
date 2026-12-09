'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

export async function sendForm(operation:string, body:FormData) {
  try {
    const response=await fetch('/api/workflow/'+operation,{method:'POST',body});
    return await response.json() as {ok:boolean;message:string;field?:string};
  } catch {
    return {ok:false,message:'Could not reach ImpactBridge. Check your connection and retry.'};
  }
}

export default function MutationForm({operation,children,className,resetOnSuccess=false,onSuccess,confirmMessage}:{
  operation:string;children:ReactNode;className?:string;resetOnSuccess?:boolean;onSuccess?:()=>void;confirmMessage?:string
}) {
  const router=useRouter();
  const [pending,setPending]=useState(false);
  const [state,setState]=useState({ok:false,message:''});

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(pending)return;
    if(confirmMessage && !window.confirm(confirmMessage)) return;
    const form=event.currentTarget;
    const submitter=(event.nativeEvent as SubmitEvent).submitter;
    const body=new FormData(form,submitter);
    setPending(true);
    const result=await sendForm(operation,body);
    setPending(false);
    setState(result);
    if(result.ok){
      if(resetOnSuccess)form.reset();
      onSuccess?.();
      router.refresh();
    }
    else if('field' in result&&result.field){
      // Wait until React re-enables the fieldset before focusing the invalid control.
      requestAnimationFrame(()=>{
        const control=form.elements.namedItem(result.field!);
        if(control instanceof HTMLInputElement||control instanceof HTMLSelectElement||control instanceof HTMLTextAreaElement){
          control.setAttribute('aria-invalid','true');
          control.setCustomValidity(result.message);
          control.focus();
          control.reportValidity();
        }
      });
    }
  }
  return <form action={'/api/workflow/'+operation} method="post" encType="multipart/form-data" onSubmit={submit} onInput={event=>{
    const control=event.target;
    if(control instanceof HTMLInputElement||control instanceof HTMLSelectElement||control instanceof HTMLTextAreaElement){
      control.removeAttribute('aria-invalid');
      control.setCustomValidity('');
    }
  }} className="mutationForm">
    <fieldset disabled={pending} aria-busy={pending} className={className}>{children}</fieldset>
    {pending&&<p role="status">Saving…</p>}
    {!pending&&state.message && <p role={state.ok?'status':'alert'} className={state.ok?'success':'error'}>{state.message}</p>}
  </form>;
}
