'use client';

import { Fragment, useId, useRef, useState, type ReactNode } from 'react';
import MutationForm from './mutation-form';

export default function RecordFormDialog({
  children,
  operation = 'saveInventory',
  triggerLabel = 'Register a project',
  dialogTitle = 'Register a project',
  submitLabel = 'Register project',
  successText = 'Project registered.',
  triggerClassName = 'projectRegistrationTrigger',
  formClassName,
  resetOnSuccess = true,
}: {
  children: ReactNode;
  operation?: string;
  triggerLabel?: string;
  dialogTitle?: string;
  submitLabel?: string;
  successText?: string;
  triggerClassName?: string;
  formClassName?: string;
  resetOnSuccess?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [saved, setSaved] = useState(false);
  const [formVersion, setFormVersion] = useState(0);

  return (
    <>
      <button
        className={triggerClassName}
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setSaved(false);
          dialog.current?.showModal();
        }}
      >
        {triggerLabel}
      </button>
      {saved && (
        <p role="status" className="success">
          {successText}
        </p>
      )}
      <dialog ref={dialog} className="recordFormDialog" aria-labelledby={titleId}>
        <h2 id={titleId}>{dialogTitle}</h2>
        <MutationForm
          operation={operation}
          className={formClassName ? 'recordFormFields '+formClassName : 'recordFormFields'}
          resetOnSuccess={resetOnSuccess}
          onSuccess={() => {
            dialog.current?.close();
            setSaved(true);
            if(resetOnSuccess)setFormVersion(version=>version+1);
          }}
        >
          <Fragment key={formVersion}>{children}</Fragment>
          <div className="recordFormActions">
            <button type="button" className="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button type="submit">{submitLabel}</button>
          </div>
        </MutationForm>
      </dialog>
    </>
  );
}
