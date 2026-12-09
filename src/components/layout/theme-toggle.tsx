'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
const eventName='impactbridge-theme-change';
let fallbackTheme:'light'|'dark'='light';
function subscribe(callback:()=>void){window.addEventListener('storage',callback);window.addEventListener(eventName,callback);return()=>{window.removeEventListener('storage',callback);window.removeEventListener(eventName,callback)}}
function snapshot(){try{return localStorage.getItem('impactbridge-theme')==='dark'?'dark':'light'}catch{return fallbackTheme}}
function serverSnapshot(){return 'light'}
export default function ThemeToggle(){
 const theme=useSyncExternalStore(subscribe,snapshot,serverSnapshot);
 useEffect(()=>{document.documentElement.dataset.theme=theme;return()=>{delete document.documentElement.dataset.theme}},[theme]);
 function toggle(){const next=theme==='dark'?'light':'dark';fallbackTheme=next;try{localStorage.setItem('impactbridge-theme',next)}catch{}document.documentElement.dataset.theme=next;window.dispatchEvent(new Event(eventName))}
 return <button type="button" className="themeToggle" aria-label={theme==='dark'?'Switch to light theme':'Switch to dark theme'} title={theme==='dark'?'Switch to light theme':'Switch to dark theme'} onClick={toggle}>{theme==='dark'?<Sun size={20} aria-hidden="true"/>:<Moon size={20} aria-hidden="true"/>}</button>
}
