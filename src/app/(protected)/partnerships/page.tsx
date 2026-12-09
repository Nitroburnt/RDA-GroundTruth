import Portal from '@/app/portal';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{section?:string;q?:string;page?:string;match?:string;status?:string;sector?:string;owner?:string;donor?:string}>}){const query=await searchParams;return <Portal kind="partnerships" section={query.section} query={query.q} page={query.page} match={query.match} status={query.status} sector={query.sector} owner={query.owner} donorFilter={query.donor}/>}

