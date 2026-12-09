import type { PoolClient } from 'pg';

export type ProgressSnapshot = {
  donor: string;
  title: string;
  scope: string | null;
  site: string;
  target: number | null;
  allocated: string;
  period: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  publishedAt?: string | null;
  publishedBy?: string | null;
  approvedUpdateIds?: string[];
  milestones: { title:string; weight:string; due:string|null; progress:string }[];
  evidence: { id:string; file_name:string }[];
  delayExplanation?: string;
};

type ProjectFacts = Pick<ProgressSnapshot,'donor'|'title'|'scope'|'site'|'target'|'allocated'> & { projectId:string };

async function verifiedContent(client:PoolClient,projectId:string,start:string|null,end:string|null) {
  const beforeEnd = "($2::date IS NULL OR reviewed_at < (($2::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'))";
  const milestones = await client.query<ProgressSnapshot['milestones'][number] & { update_ids:string[] }>(`
    SELECT m.title,m.weight,to_char(m.due_on,'YYYY-MM-DD') AS due,COALESCE(avg(COALESCE(v.claimed_pct,0)),0) AS progress,
      COALESCE(array_agg(v.id ORDER BY t.id) FILTER(WHERE v.id IS NOT NULL),ARRAY[]::uuid[]) AS update_ids
    FROM milestones m LEFT JOIN tasks t ON t.milestone_id=m.id
    LEFT JOIN LATERAL (SELECT id,claimed_pct FROM progress_updates WHERE task_id=t.id AND review_status='APPROVED'
      AND ${beforeEnd} ORDER BY reviewed_at DESC,id DESC LIMIT 1) v ON true
    WHERE m.project_id=$1 GROUP BY m.id ORDER BY m.sort_order,m.created_at,m.id`,[projectId,end]);
  const evidence = await client.query<ProgressSnapshot['evidence'][number] & { update_id:string }>(`
    SELECT e.id,e.file_name,u.id AS update_id FROM evidence e JOIN progress_updates u ON u.id=e.update_id
    JOIN tasks t ON t.id=u.task_id JOIN milestones m ON m.id=t.milestone_id
    WHERE m.project_id=$1 AND u.review_status='APPROVED' AND e.donor_visible AND ${beforeEnd}
      AND ($3::date IS NULL OR u.reviewed_at >= ($3::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
    ORDER BY e.created_at,e.id`,[projectId,end,start]);
  const updateIds = [...milestones.rows.flatMap(row=>row.update_ids),...evidence.rows.map(row=>row.update_id)];
  return {
    milestones:milestones.rows.map(({title,weight,due,progress})=>({title,weight,due,progress})),
    evidence:evidence.rows.map(({id,file_name})=>({id,file_name})),
    approvedUpdateIds:[...new Set(updateIds)].sort()
  };
}

const projectFields = 'p.id AS "projectId",p.title,p.scope,p.site,p.target_beneficiaries AS target,p.allocated_inr AS allocated,d.name AS donor';

export async function reportSnapshot(client:PoolClient,id:string,explanation='',publisherId?:string):Promise<ProgressSnapshot|null> {
  const report = await client.query<ProjectFacts & { period:string; period_start:string|null; period_end:string|null }>(`
    SELECT ${projectFields},r.period_label AS period,to_char(r.period_start,'YYYY-MM-DD') period_start,to_char(r.period_end,'YYYY-MM-DD') period_end
    FROM reports r JOIN projects p ON p.id=r.project_id JOIN donors d ON d.id=p.donor_id
    WHERE r.id=$1 AND r.status='DRAFT' ${publisherId?'FOR UPDATE OF r':''}`,[id]);
  const row = report.rows[0];
  if (!row) return null;
  const {projectId,period_start,period_end,...facts} = row;
  return {
    ...facts,...await verifiedContent(client,projectId,period_start,period_end),
    periodStart:period_start,periodEnd:period_end,delayExplanation:explanation,
    publishedBy:publisherId??null,publishedAt:publisherId?new Date().toISOString():null
  };
}

export async function currentProgress(client:PoolClient,projectId:string,donorId:string):Promise<ProgressSnapshot|null> {
  const project = await client.query<ProjectFacts>(`
    SELECT ${projectFields} FROM projects p JOIN donors d ON d.id=p.donor_id
    WHERE p.id=$1 AND p.donor_id=$2 AND p.status IN ('ACTIVE','COMPLETED')`,[projectId,donorId]);
  const row=project.rows[0];
  if(!row) return null;
  return {...row,...await verifiedContent(client,row.projectId,null,null),period:'Current verified progress'};
}
