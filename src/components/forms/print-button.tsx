'use client';
import { Printer } from 'lucide-react';
export default function PrintButton() {
  return <button className="reportPrint" onClick={()=>window.print()}><Printer size={16} aria-hidden="true"/> Print or save as PDF</button>;
}
