export type Health = { status: 'COMPLETED'|'UNKNOWN'|'RED'|'AMBER'|'GREEN'; reason: string; action: string };
export type HealthInput = { completed: boolean; hasPlan: boolean; items: { title: string; dueOn: string|null; progress: number; blocker: string|null }[]; pendingReviewHours: number[]; businessDate: string };
export function projectHealth(input: HealthInput): Health {
  if (input.completed) return { status:'COMPLETED', reason:'Project formally completed', action:'No action required' };
  if (!input.hasPlan) return { status:'UNKNOWN', reason:'No execution plan', action:'Create milestones and tasks' };
  const blocked = input.items.find(i => i.progress < 100 && i.blocker?.trim());
  if (blocked) return { status:'RED', reason:`${blocked.title}: ${blocked.blocker}`, action:'Resolve the active blocker' };
  const overdue = input.items.find(i => i.progress < 100 && i.dueOn && i.dueOn < input.businessDate);
  if (overdue) return { status:'RED', reason:`${overdue.title} is overdue`, action:'Review the deadline and recovery plan' };
  const limit = new Date(`${input.businessDate}T00:00:00Z`); limit.setUTCDate(limit.getUTCDate()+7);
  if (input.pendingReviewHours.some(h => h > 48)) return { status:'AMBER', reason:'A review has been pending for over 48 hours', action:'Review the submission' };
  const soon = input.items.find(i => i.progress < 100 && i.dueOn && i.dueOn >= input.businessDate && i.dueOn <= limit.toISOString().slice(0,10));
  if (soon) return { status:'AMBER', reason:`${soon.title} is due within seven days`, action:'Check progress with the owner' };
  return { status:'GREEN', reason:'No detected risk', action:'Continue monitoring' };
}
export function weightedProgress(milestones: { weight: number; tasks: number[] }[]): number {
  const valid = milestones.filter(m => m.weight > 0);
  const weights = valid.reduce((sum,m)=>sum+m.weight,0);
  return weights ? valid.reduce((sum,m)=>sum+m.weight*(m.tasks.length ? m.tasks.reduce((a,b)=>a+b,0)/m.tasks.length : 0),0)/weights : 0;
}
