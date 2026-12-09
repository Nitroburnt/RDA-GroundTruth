'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';

export default function SignOutButton() {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function signOut() {
    setBusy(true);
    setMessage('');
    try {
      const result=await authClient.signOut();
      if(result.error)throw new Error();
      router.replace('/login');
      router.refresh();
    } catch {
      setMessage('Could not sign out. Try again.');
      setBusy(false);
    }
  }
  return <><button className="signout" type="button" disabled={busy} onClick={signOut}>{busy?'Signing out…':'Sign out'}</button>
    {message&&<p role="alert">{message}</p>}</>;
}
