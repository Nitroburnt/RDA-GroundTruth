import MutationForm from './mutation-form';

type Person = { user_id:string; name:string; role:string };
type Task = { id:string; title:string; description:string|null; target_description:string|null; assignee_id:string|null; assignee_name?:string|null; due_date:string|null; verified_pct:number };
type Milestone = { id:string; title:string; description:string|null; due_date:string|null; weight:string; verified_pct:string; tasks:Task[] };

export default function ProjectPlan({project,milestones,workers,editable,showTasks}:{
  project:string;milestones:Milestone[];workers:Person[];editable:boolean;showTasks:boolean
}) {
  const workerNames = new Map(workers.map(worker => [worker.user_id, worker.name]));
  return <div className="projectPlan">
    <h3>Milestones</h3>
    {!milestones.length && <p className="muted">No milestones planned yet.</p>}
    {milestones.map(milestone=>{
      const pct = Math.max(0, Math.min(100, Math.round(Number(milestone.verified_pct || 0))));
      return <details key={milestone.id}>
      <summary>{milestone.title} · {pct}% verified</summary>
      <div className="milestoneMeta">
        <div className="progress" role="progressbar" aria-label={`${milestone.title} verified progress`} aria-valuenow={pct}><span style={{width:`${pct}%`}}/></div>
      </div>
      <p>{milestone.description}</p><p>Due {milestone.due_date||'not set'}</p>
      {editable && <details><summary>Edit milestone</summary><MilestoneForm project={project} milestone={milestone}/></details>}
      {showTasks && milestone.tasks.map(task=>{
        const assignedWorker = task.assignee_name || (task.assignee_id ? workerNames.get(task.assignee_id) : null) || null;
        return <div className="item" key={task.id}>
          <div className="itemTop">
            <b>{task.title}</b>
            {assignedWorker && <span className="badge">{assignedWorker}</span>}
          </div>
          <p>{task.verified_pct}% verified · Due {task.due_date||'not set'}</p>
          {assignedWorker && <p>Assigned worker: <strong>{assignedWorker}</strong></p>}
          <div className="milestoneMeta"><div className="progress" role="progressbar" aria-label={`${task.title} verified progress`} aria-valuenow={Number(task.verified_pct)}><span style={{width:`${task.verified_pct}%`}}/></div></div>
          <p>{task.description}</p><p>{task.target_description}</p>
          {editable && !task.assignee_id && <details><summary>Assign field worker</summary><TaskForm milestone={milestone.id} workers={workers} task={task}/></details>}
        </div>;
      })}
      {editable && <details><summary>Assign a new task</summary><TaskForm milestone={milestone.id} workers={workers}/></details>}
    </details>;
    })}
    {editable && <details><summary>Add a milestone</summary><MilestoneForm project={project}/></details>}
  </div>;
}

function MilestoneForm({project,milestone}:{project:string;milestone?:Milestone}) {
  return <MutationForm operation="saveMilestone">
    <input type="hidden" name="project" value={project}/><input type="hidden" name="milestone" value={milestone?.id||''}/>
    <label>Milestone title<input name="title" defaultValue={milestone?.title} required maxLength={150}/></label>
    <label>MoU deliverable<textarea name="description" defaultValue={milestone?.description||''} maxLength={2000}/></label>
    <label>Weight<input name="weight" type="number" min="0.01" step="0.01" defaultValue={milestone?.weight||1} required/></label>
    <label>Due date<input name="due" type="date" defaultValue={milestone?.due_date||''} required/></label>
    <button>Save milestone</button>
  </MutationForm>;
}

function TaskForm({milestone,workers,task}:{milestone:string;workers:Person[];task?:Task}) {
  return <MutationForm operation="createTask" resetOnSuccess={!task}>
    <input type="hidden" name="milestone" value={milestone}/><input type="hidden" name="task" value={task?.id||''}/>
    <label>Task title<input name="title" defaultValue={task?.title} required maxLength={150}/></label>
    <label>Instructions<textarea name="description" defaultValue={task?.description||''} maxLength={2000}/></label>
    <label>Expected result<input name="target" defaultValue={task?.target_description||''} maxLength={2000}/></label>
    <label>Field worker<select name="worker" required defaultValue={task?.assignee_id||''}><option value="" disabled>Select worker</option>
      {workers.map(worker=><option key={worker.user_id} value={worker.user_id}>{worker.name}</option>)}</select></label>
    <label>Due date<input name="due" type="date" defaultValue={task?.due_date||''} required/></label>
    <button disabled={!workers.length}>Save task</button>
  </MutationForm>;
}
