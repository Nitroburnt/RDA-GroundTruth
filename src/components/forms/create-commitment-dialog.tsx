'use client';
import { useState } from 'react';
import MutationForm from '@/components/forms/mutation-form';
import FundingLocationInput from '@/components/forms/funding-location-input';
import FundingSectorInput from '@/components/forms/funding-sector-input';

export default function CreateCommitmentDialog({donorOptions, isDonor}:{donorOptions:{id:string;name:string}[]; isDonor:boolean}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="createCommitmentBtn" onClick={()=>setOpen(true)}>+ Create Commitment</button>
    {open && <div className="modalOverlay" role="dialog" aria-modal="true" aria-label="Create Commitment" onClick={(e)=>{ if(e.target===e.currentTarget) setOpen(false); }}>
      <div className="modalCard commitmentModal">
        <div className="modalHead">
          <div><p className="eyebrow">NEW COMMITMENT</p><h2>Create commitment</h2><p className="muted modalSub">Record a new funding offer with budget, sector, and location.</p></div>
          <button type="button" className="secondary modalClose" onClick={()=>setOpen(false)} aria-label="Close">×</button>
        </div>
        <MutationForm operation="createRequest" className="formgrid fundingOfferForm modalFormGrid" onSuccess={()=>setOpen(false)}>
          {!isDonor && <label>Donor<select name="donor" required defaultValue=""><option value="" disabled>Select donor</option>{donorOptions.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
          <label>Budget<input name="budget" type="text" inputMode="numeric" pattern="[0-9]+(\\.[0-9]{1,2})?" minLength={5} required className="noSpin" title="Enter a numeric amount (minimum 10000)"/></label>
          <FundingSectorInput/>
          <FundingLocationInput/>
          <label className="offerNotes">Notes<textarea name="notes" rows={4} maxLength={2000}/></label>
          <div className="inline modalActions">
            <button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancel</button>
            <button type="submit">Save commitment</button>
          </div>
        </MutationForm>
      </div>
    </div>}
  </>;
}
