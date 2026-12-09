import { PORTAL_PAGE_SIZE } from '@/services/portal-list';

export function ListFilters({section,query,status,options}:{
  section:string;query:string;status:string;options:string[];
}) {
  return <form method="get" className="formgrid listFilters">
    <input type="hidden" name="section" value={section}/>
    <label>Search<input name="q" defaultValue={query} maxLength={150}/></label>
    {!!options.length&&<label className="statusFilter">Status<select name="status" defaultValue={status}>
      <option value="">All statuses</option>
      {options.map(option=><option key={option} value={option}>{option.replaceAll('_',' ')}</option>)}
    </select></label>}
    <div className="inline"><button>Apply filters</button>{(query||status)&&<a href={'?section='+section}>Clear filters</a>}</div>
  </form>;
}

export function ListPager({section,query,status,page,count}:{
  section:string;query:string;status:string;page:number;count:number;
}) {
  const last=Math.max(1,Math.ceil(count/PORTAL_PAGE_SIZE));
  const href=(target:number)=>'?'+new URLSearchParams({section,q:query,status,page:String(target)});
  if(last<=1&&page===1)return null;
  return <nav className="paging" aria-label="List pages">
    {page>1&&<a href={href(Math.min(page-1,last))}>Previous</a>}
    <span>Page {page} of {last} · {count} records</span>
    {page<last&&<a href={href(page+1)}>Next</a>}
  </nav>;
}
