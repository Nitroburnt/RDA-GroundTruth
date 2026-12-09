import { auth } from '@/lib/auth';
import { suggestLocations } from '@/services/locations';

const noStore = { 'Cache-Control': 'private, no-store' };

export async function GET(request:Request) {
  const session=await auth.api.getSession({headers:request.headers});
  if(!session)return Response.json({message:'Sign in to search locations.'},{status:401,headers:noStore});
  const query=new URL(request.url).searchParams.get('q')?.trim().slice(0,160)||'';
  return Response.json({locations:await suggestLocations(query)},{headers:noStore});
}
