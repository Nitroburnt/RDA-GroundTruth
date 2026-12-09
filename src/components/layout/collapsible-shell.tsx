'use client';
import { useState, useSyncExternalStore } from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen, X, CircleUserRound } from 'lucide-react';
import { usePathname } from 'next/navigation';
function subscribe(callback:()=>void){const media=window.matchMedia('(max-width: 700px)');media.addEventListener('change',callback);return()=>media.removeEventListener('change',callback)}
function isMobile(){return window.matchMedia('(max-width: 700px)').matches}
function serverMobile(){return false}
export default function CollapsibleShell({sidebar,children,hasMobileBottomNav=false}:{sidebar:React.ReactNode;children:React.ReactNode;hasMobileBottomNav?:boolean}) {
 const pathname=usePathname();
 const mobile=useSyncExternalStore(subscribe,isMobile,serverMobile);
 const [desktopExpanded,setDesktopExpanded]=useState(true);
 const [mobileExpanded,setMobileExpanded]=useState(false);
 const expanded=mobile?!hasMobileBottomNav&&mobileExpanded:desktopExpanded;
 return <div className={`shell${expanded?'':' shellCollapsed'}${hasMobileBottomNav?' shellWithBottomNav':''}`}>
  <aside className="portalSidebar">
   <div className="mobileBar"><div className="mobileBrand"><span className="mark" aria-hidden="true">✳</span> ImpactBridge</div>{!hasMobileBottomNav&&<><button className="mobileMenuToggle" type="button" aria-expanded={mobileExpanded} aria-controls="portal-navigation" aria-label={mobileExpanded?'Close navigation':'Open navigation'} onClick={()=>setMobileExpanded(value=>!value)}>{mobileExpanded?<X size={22} aria-hidden="true"/>:<Menu size={22} aria-hidden="true"/>}</button><a className="mobileProfileLink" href={`${pathname}?section=profile`} aria-label="Profile"><CircleUserRound size={23} aria-hidden="true"/></a></>}</div>
   <button className="sidebarToggle" type="button" aria-expanded={desktopExpanded} aria-controls="portal-navigation" aria-label={desktopExpanded?'Collapse sidebar':'Expand sidebar'} onClick={()=>setDesktopExpanded(value=>!value)}>
    {desktopExpanded?<PanelLeftClose size={20} aria-hidden="true"/>:<PanelLeftOpen size={20} aria-hidden="true"/>}
   </button>
   <div id="portal-navigation" className="sidebarContents" hidden={!expanded}>{sidebar}</div>
  </aside>
  {children}
 </div>;
}


