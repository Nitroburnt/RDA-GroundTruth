'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import MutationForm from './mutation-form';

export default function RegisterProjectDialog({children}:{children:ReactNode}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const titleId=useId();
  const [registered,setRegistered]=useState(false);

  return <>
    <button className="projectRegistrationTrigger" type="button" aria-haspopup="dialog" onClick={()=>{
      setRegistered(false);
      dialog.current?.showModal();
    }}>Register a project</button>
    {registered&&<p role="status" className="success">Project registered.</p>}
    <dialog ref={dialog} className="projectRegistrationDialog" aria-labelledby={titleId}>
      <h2 id={titleId}>Register a project</h2>
      <MutationForm operation="saveInventory" className="projectRegistrationFields" resetOnSuccess onSuccess={()=>{
        dialog.current?.close();
        setRegistered(true);
      }}>
        {children}
        <div className="projectRegistrationActions">
          <button type="button" className="secondary" onClick={()=>dialog.current?.close()}>Cancel</button>
          <button type="submit">Register project</button>
        </div>
      </MutationForm>
    </dialog>
  </>;
}
