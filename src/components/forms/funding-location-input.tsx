'use client';

export default function FundingLocationInput({defaultValue=''}:{defaultValue?:string}) {
  return <label>Preferred location
    <input name="location" type="text" defaultValue={defaultValue} maxLength={150} required />
  </label>;
}
