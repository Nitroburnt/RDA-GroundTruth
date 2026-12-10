'use client';

import { useId, useRef } from 'react';
import MutationForm from './mutation-form';

export default function CloseOffer({ request, hasAssessment, hasUnallocatedCost }: {
  request: string;
  hasAssessment: boolean;
  hasUnallocatedCost: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  if (!hasAssessment) {
    return <MutationForm operation="closeRequest">
      <input type="hidden" name="request" value={request} />
      <button className="secondary">Close offer</button>
    </MutationForm>;
  }

  return <>
    <button type="button" className="secondary" onClick={() => dialog.current?.showModal()}>Close offer</button>
    <dialog ref={dialog} className="offerClosureDialog" aria-labelledby={titleId} aria-describedby={descriptionId}>
      <h2 id={titleId}>Needs assessment costs</h2>
      <p id={descriptionId}>
        {hasUnallocatedCost
          ? 'A needs assessment was requested for this offer. Operations must request its expenses and the donor must allocate the full assessment cost before the offer can close.'
          : 'The donor has allocated the assessment costs. Closing this offer will withdraw any pending project proposals.'}
      </p>
      <button type="button" className="secondary" onClick={() => dialog.current?.close()}>
        {hasUnallocatedCost ? 'Back to offer' : 'Cancel'}
      </button>
      {!hasUnallocatedCost && <MutationForm operation="closeRequest">
        <input type="hidden" name="request" value={request} />
        <input type="hidden" name="confirmAssessmentCosts" value="yes" />
        <button>Confirm close offer</button>
      </MutationForm>}
    </dialog>
  </>;
}
