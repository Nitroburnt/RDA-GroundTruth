'use client';

import { useState } from 'react';
import { customSectorOption, fundingSectors } from '@/lib/funding-sectors';

export default function FundingSectorInput() {
  const [choice,setChoice] = useState('');
  return <div className="fundingSectorInput">
    <label>Preferred sector
      <select name="sector" required value={choice} onChange={event=>setChoice(event.target.value)}>
        <option value="" disabled>Select a sector</option>
        {fundingSectors.map(sector=><option key={sector}>{sector}</option>)}
        <option value={customSectorOption}>Custom sector</option>
      </select>
    </label>
    {choice===customSectorOption && <label>Custom sector name
      <input name="customSector" required minLength={2} maxLength={150}/>
    </label>}
  </div>;
}
