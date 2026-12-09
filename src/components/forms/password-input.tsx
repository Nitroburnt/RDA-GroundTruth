'use client';
import { useState } from 'react';

export default function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement> & {label:string}) {
  const {label, className, ...rest} = props;
  const [show,setShow] = useState(false);
  return <label>{label}
    <div className="passwordField">
      <input {...rest} type={show ? 'text' : 'password'} className={className} />
      <button type="button" className="passwordToggle" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={()=>setShow(v=>!v)}>
        {show ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.86 21.86 0 0 1 5.06-6.94"/><path d="M9.9 4.24A10.54 10.54 0 0 1 12 4c7 0 11 8 11 8a21.83 21.83 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="m1 1 22 22"/></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
        )}
      </button>
    </div>
  </label>;
}
