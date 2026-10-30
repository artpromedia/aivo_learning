import {SVGProps} from 'react';
export function Icon({name,...props}:SVGProps<SVGSVGElement>&{name:string}){const paths:Record<string,React.ReactNode>={
 search:<><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></>,
 bag:<><path d="M5 7h14l1 14H4L5 7Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></>,
 arrow:<><path d="M4 12h15M13 6l6 6-6 6"/></>,
 chevron:<path d="m9 5 7 7-7 7"/>,
 plus:<path d="M12 5v14M5 12h14"/>,
 minus:<path d="M5 12h14"/>,
 close:<path d="m6 6 12 12M6 18 18 6"/>,
 menu:<path d="M4 6h16M4 12h16M4 18h16"/>,
 check:<path d="m5 12 4 4L19 6"/>,
 leaf:<><path d="M20 4C5 1 1 17 9 20c8 3 12-7 11-16Z"/><path d="m6 19 9-10"/></>,
 spark:<><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/></>,
 grid:<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
 heart:<path d="M20 5c-3-3-7-1-8 2-1-3-5-5-8-2-4 5 2 10 8 15 6-5 12-10 8-15Z"/>,
 lock:<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
 };return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]||paths.arrow}</svg>}
