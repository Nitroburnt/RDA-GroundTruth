'use client';

import Link from 'next/link';
import { useLinkStatus } from 'next/link';
import type { ComponentProps } from 'react';

function NavigationFeedback() {
  const {pending}=useLinkStatus();
  return pending?<span className="srOnly" role="status">Loading…</span>:null;
}

export default function PortalLink({children,...props}:ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={false}>{children}<NavigationFeedback/></Link>;
}
