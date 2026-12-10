'use client';

import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

export default function ExpandableCard({heading,children}:{heading:ReactNode;children:ReactNode}) {
  const detailsId=useId();
  const [expanded,setExpanded]=useState(false);

  return <article className="item">
    <button type="button" className="expandableCardToggle" aria-expanded={expanded} aria-controls={detailsId}
      onClick={()=>setExpanded(open=>!open)}>
      <span>{heading}</span><ChevronDown size={18} aria-hidden="true"/>
    </button>
    <div id={detailsId} inert={!expanded} className="expandableCardDetails">
      <div className="expandableCardDetailsClip"><div className="expandableCardDetailsBody">{children}</div></div>
    </div>
  </article>;
}
