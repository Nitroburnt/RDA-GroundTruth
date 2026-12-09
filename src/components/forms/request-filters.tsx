'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Opt = {id:string;name:string};
export default function RequestFilters({section,query,status,options,sector,owner,donor,sectors,owners,donors}:{
  section:string; query:string; status:string; options:string[]; sector:string; owner:string; donor:string;
  sectors:string[]; owners:Opt[]; donors:Opt[];
}) {
  const router = useRouter();
  const [q,setQ] = useState(query);
  const [st,setSt] = useState(status);
  const [sec,setSec] = useState(sector);
  const [own,setOwn] = useState(owner);
  const [don,setDon] = useState(donor);
  const timer = useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>{ setQ(query); setSt(status); setSec(sector); setOwn(owner); setDon(donor); },[query,status,sector,owner,donor,section]);
  useEffect(()=>()=>{ if(timer.current) clearTimeout(timer.current); },[]);
  const go = (nq=q, ns=st, nsec=sec, nown=own, nd=don) => {
    const p = new URLSearchParams({section});
    if(nq.trim()) p.set('q', nq.trim());
    if(ns) p.set('status', ns);
    if(nsec) p.set('sector', nsec);
    if(nown) p.set('owner', nown);
    if(nd) p.set('donor', nd);
    router.replace('?' + p.toString(), {scroll:false});
  };
  const onQ = (v:string) => { setQ(v); if(timer.current) clearTimeout(timer.current); timer.current=setTimeout(()=>go(v,st,sec,own,don),250); };
  const setAndGo = (kind:'st'|'sec'|'own'|'don', v:string) => {
    if(timer.current) clearTimeout(timer.current);
    const nq=q, ns=kind==='st'?v:st, nsec=kind==='sec'?v:sec, nown=kind==='own'?v:own, nd=kind==='don'?v:don;
    setSt(ns); setSec(nsec); setOwn(nown); setDon(nd);
    go(nq,ns,nsec,nown,nd);
  };
  const clear = () => { if(timer.current) clearTimeout(timer.current); setQ(''); setSt(''); setSec(''); setOwn(''); setDon(''); router.replace('?'+new URLSearchParams({section}).toString(),{scroll:false}); };
  const hasAny = q||st||sec||own||don;
  return <form method="get" className="formgrid filterToolbar listFilters requestFilters" onSubmit={e=>{e.preventDefault(); if(timer.current) clearTimeout(timer.current); go();}}>
    <input type="hidden" name="section" value={section}/>
    <label className="filterSearch">Search<input name="q" value={q} onChange={e=>onQ(e.target.value)} placeholder="Type to search..." maxLength={150}/></label>
    {options.length>1 && <label className="statusFilter">Status<select name="status" value={st} onChange={e=>setAndGo('st',e.target.value)}><option value="">All statuses</option>{options.map(o=><option key={o} value={o}>{o.replaceAll('_',' ')}</option>)}</select></label>}
    <label className="statusFilter">Preferred Sector<select value={sec} onChange={e=>setAndGo('sec',e.target.value)}><option value="">All sectors</option>{sectors.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
    <label className="statusFilter">Relationship Executive<select value={own} onChange={e=>setAndGo('own',e.target.value)}><option value="">All executives</option>{owners.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
    <label className="statusFilter">Donor<select value={don} onChange={e=>setAndGo('don',e.target.value)}><option value="">All donors</option>{donors.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
    {hasAny && <div className="inline"><button type="button" className="secondary" onClick={clear}>Clear filters</button></div>}
  </form>;
}
