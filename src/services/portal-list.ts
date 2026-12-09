import { pool } from '@/lib/db';

export const PORTAL_PAGE_SIZE=20;

export function pageNumber(value:unknown) {
  const parsed=Number(value);
  return Number.isSafeInteger(parsed)&&parsed>0&&parsed<=100000 ? parsed : 1;
}

export async function readPortalList<Row extends import('pg').QueryResultRow=import('pg').QueryResultRow>(sql:string,params:unknown[],options:{
  active:boolean;query:string;status:string;page:number;order:string;
}) {
  if(!options.active) return {items:[],count:0};
  // The SQL and sort expression come from the section definition. Filter values are parameters.
  const parameter=params.length+1;
  const result=await pool.query(`
    WITH scoped AS (${sql}), filtered AS (
      SELECT * FROM scoped WHERE strpos(lower(search_text),lower($${parameter}))>0
        AND ($${parameter+1}='' OR list_status=$${parameter+1})
    )
    SELECT (SELECT count(*)::int FROM filtered) AS count,
      COALESCE((SELECT jsonb_agg(to_jsonb(results)-'search_text'-'list_status') FROM (
        SELECT * FROM filtered ORDER BY ${options.order} LIMIT $${parameter+2} OFFSET $${parameter+3}
      ) results),'[]'::jsonb) AS items`,[...params,options.query,options.status,PORTAL_PAGE_SIZE,(options.page-1)*PORTAL_PAGE_SIZE]);
  const {items,count}=result.rows[0];
  return {items:items as Row[],count:Number(count)};
}
