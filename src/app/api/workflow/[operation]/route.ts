import { submitPortalForm } from '@/app/actions';

const maxBody = 16 * 1024 * 1024;
const json = (body:unknown,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

export async function POST(request:Request,{params}:{params:Promise<{operation:string}>}) {
  const origin = request.headers.get('origin');
  const expected = process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL).origin : new URL(request.url).origin;
  if (origin!==expected) return json({ok:false,message:'This request must come from the ImpactBridge portal.'},403);
  if (Number(request.headers.get('content-length'))>maxBody) return json({ok:false,message:'The submission is too large.'},413);
  const {operation} = await params;
  let form:FormData;
  try { form = await request.formData(); }
  catch { return json({ok:false,message:'The form could not be read.'},400); }
  try {
    const result=await submitPortalForm(operation,form);
    return json({ok:result.ok,message:result.message,...('field' in result?{field:result.field}:{})},result.status);
  } catch (error) {
    if (error instanceof Error && 'digest' in error && String(error.digest).includes('/login')) {
      return json({ok:false,message:'Sign in before submitting changes.'},401);
    }
    throw error;
  }
}
