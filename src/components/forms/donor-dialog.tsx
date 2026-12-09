'use client';
import { useState } from 'react';
import MutationForm from '@/components/forms/mutation-form';

type Exec = {user_id:string;name:string};
type Donor = {id:string;name:string;contact_name:string|null;contact_email:string|null;account_owner_id:string|null};

export default function DonorDialog({executives, donor}:{executives:Exec[]; donor?:Donor}) {
  const [open,setOpen] = useState(false);
  const isEdit = !!donor;
  return <>
    {isEdit
      ? <button type="button" className="iconBtn" aria-label="Edit donor account" title="Edit donor account" onClick={()=>setOpen(true)}>✎</button>
      : <button type="button" className="createCommitmentBtn" onClick={()=>setOpen(true)}>+ Add Donor Account</button>}
    {open && <div className="modalOverlay" role="dialog" aria-modal="true" aria-label={isEdit?'Edit Donor Account':'Add Donor Account'} onClick={(e)=>{ if(e.target===e.currentTarget) setOpen(false); }}>
      <div className="modalCard">
        <div className="modalHead">
          <div><p className="eyebrow">{isEdit ? 'EDIT DONOR' : 'NEW DONOR'}</p><h2>{isEdit ? 'Edit donor account' : 'Add donor account'}</h2></div>
          <button type="button" className="secondary modalClose" onClick={()=>setOpen(false)} aria-label="Close">×</button>
        </div>
        <MutationForm operation="saveDonor" className="formgrid fundingOfferForm modalFormGrid" onSuccess={()=>setOpen(false)}>
          <input type="hidden" name="donor" value={donor?.id||''}/>
          <label>Donor name<input name="name" defaultValue={donor?.name||''} required maxLength={150} placeholder=""/></label>
          <label>Contact person<input name="contact" defaultValue={donor?.contact_name||''} maxLength={150} placeholder=""/></label>
          <label>Contact email<input name="email" type="email" defaultValue={donor?.contact_email||''} maxLength={254} placeholder=""/></label>
          <label>Relationship Executive<select name="owner" defaultValue={donor?.account_owner_id||''}>
            <option value="">Unassigned</option>
            {executives.map(e=><option key={e.user_id} value={e.user_id}>{e.name}</option>)}
          </select></label>
          <div className="inline modalActions">
            <button type="submit">{isEdit ? 'Save changes' : 'Add donor account'}</button>
            <button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancel</button>
          </div>
        </MutationForm>
      </div>
    </div>}
  </>;
}
