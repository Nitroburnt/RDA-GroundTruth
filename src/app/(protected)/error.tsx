'use client';

export default function PortalError({reset}:{reset:()=>void}) {
  return <main className="report">
    <h1>ImpactBridge could not load this page</h1>
    <p>Try loading it again.</p>
    <button className="reportPrint" type="button" onClick={reset}>Try again</button>
  </main>;
}
