import MutationForm from './mutation-form';

type RequestItem = { id:string; donor:string; status:string; preferred_vertical:string|null; preferred_location:string|null; budget_inr:string; allocated:string };
type Candidate = { id:string; title:string; site:string; district:string|null; state:string|null; scope:string|null; vertical:string; estimate_inr:string; target_beneficiaries:number|null };

const money = (amount:number) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(amount);

export default function Matching({requests,candidates,selected}:{requests:RequestItem[];candidates:Candidate[];selected?:string}) {
  const open = requests.filter(request=>request.status==='OPEN');
  const request = open.find(request=>request.id===selected);
  const remaining = request ? Number(request.budget_inr)-Number(request.allocated) : 0;
  const eligible = request ? candidates.filter(project=>
    (!request.preferred_vertical || project.vertical.toLowerCase()===request.preferred_vertical.toLowerCase()) &&
    (!request.preferred_location || [project.site,project.district,project.state].some(location=>location?.toLowerCase()===request.preferred_location?.toLowerCase())) &&
    Number(project.estimate_inr)<=remaining) : [];

  return <section className="card">
    <h2>Find a project for a commitment</h2>
    <form method="get" className="formgrid">
      <input type="hidden" name="section" value="matching"/>
      <label>Funding request<select name="match" defaultValue={request?.id||''} required>
        <option value="" disabled>Select request</option>
        {open.map(request=><option key={request.id} value={request.id}>{request.donor} · {request.preferred_vertical} · {money(Number(request.budget_inr)-Number(request.allocated))} remaining</option>)}
      </select></label>
      <button disabled={!open.length}>Find eligible projects</button>
    </form>
    {request && <div className="grid">
      {eligible.length ? eligible.map(project=><article className="item" key={project.id}>
        <h3>{project.title}</h3><p>{project.vertical} · {project.site}</p><p>{project.scope}</p>
        <p>Planned beneficiaries: {project.target_beneficiaries??'Unspecified'}</p>
        <p>{money(Number(project.estimate_inr))} estimated · {money(remaining-Number(project.estimate_inr))} remaining after allocation</p>
        <MutationForm operation="createProposal"><input type="hidden" name="request" value={request.id}/>
          <input type="hidden" name="project" value={project.id}/><button>Send proposal</button>
        </MutationForm>
      </article>) : <p className="muted">No eligible projects. Request a need assessment below.</p>}
    </div>}
  </section>;
}
