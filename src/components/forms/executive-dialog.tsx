'use client';
import { useState } from 'react';
import MutationForm from '@/components/forms/mutation-form';
import PasswordInput from '@/components/forms/password-input';

type Exec = {user_id:string;name:string;email?:string|null};

export default function ExecutiveDialog({executive}:{executive?:Exec}) {
  const [open,setOpen] = useState(false);
  const isEdit = !!executive;
  return <>
    {isEdit
      ? <button type="button" className="iconBtn" aria-label="Edit executive" title="Edit executive" onClick={()=>setOpen(true)}>✎</button>
      : <button type="button" className="createCommitmentBtn" onClick={()=>setOpen(true)}>+ Add Executive</button>}
    {open && <div className="modalOverlay" role="dialog" aria-modal="true" aria-label={isEdit?'Edit Executive':'Add Executive'} onClick={(e)=>{ if(e.target===e.currentTarget) setOpen(false); }}>
      <div className="modalCard">
        <div className="modalHead">
          <div><p className="eyebrow">{isEdit ? 'EDIT EXECUTIVE' : 'NEW EXECUTIVE'}</p><h2>{isEdit ? 'Edit Partnership Executive' : 'Add Partnership Executive'}</h2></div>
          <button type="button" className="secondary modalClose" onClick={()=>setOpen(false)} aria-label="Close">×</button>
        </div>
        <MutationForm operation="saveExecutive" className="formgrid fundingOfferForm modalFormGrid" onSuccess={()=>setOpen(false)}>
          <input type="hidden" name="user" value={executive?.user_id||''}/>
          <label>Name<input name="name" defaultValue={executive?.name||''} required maxLength={150} /></label>
          <label>Email<input name="email" type="email" defaultValue={executive?.email||''} required maxLength={254} /></label>
          {!isEdit && <PasswordInput label="Temporary password" name="password" minLength={8} maxLength={128} required placeholder="Minimum 8 characters" autoComplete="new-password" />}
          <div className="inline modalActions">
            <button type="submit">{isEdit ? 'Save changes' : 'Create executive'}</button>
            <button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancel</button>
          </div>
        </MutationForm>
      </div>
    </div>}
  </>;
}
