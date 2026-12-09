'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ProjectSearch({query}:{query:string}) {
  const router = useRouter();
  const [value, setValue] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setValue(query); }, [query]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const go = (next:string) => {
    const params = new URLSearchParams({section:'projects'});
    const t = next.trim();
    if (t) params.set('q', t);
    router.replace('?' + params.toString(), {scroll:false});
  };
  return <form method="get" className="formgrid filterToolbar" onSubmit={e=>{e.preventDefault(); if(timer.current) clearTimeout(timer.current); go(value);}}>
    <input type="hidden" name="section" value="projects"/>
    <label className="filterSearch">Search by title, site, sector, or status
      <input name="q" value={value} maxLength={150} placeholder="Type to search..." onChange={e=>{const v=e.target.value; setValue(v); if(timer.current) clearTimeout(timer.current); timer.current=setTimeout(()=>go(v),250);}} />
    </label>
    {value && <div className="inline"><button type="button" className="secondary" onClick={()=>{if(timer.current) clearTimeout(timer.current); setValue(''); go('');}}>Clear</button></div>}
  </form>;
}
