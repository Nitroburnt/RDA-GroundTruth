import { redirect } from 'next/navigation';
import { currentProfile, portal } from '@/lib/session';
export const dynamic='force-dynamic';
export default async function Workspace(){const profile=await currentProfile();redirect(portal(profile.role))}
