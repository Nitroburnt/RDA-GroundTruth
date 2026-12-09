import ServiceWorker from './service-worker';
import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title:'ImpactBridge', description:'Connect commitments. Deliver impact.' };
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="en"><body><ServiceWorker/>{children}</body></html>}
