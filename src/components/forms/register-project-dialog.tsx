'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import MutationForm from './mutation-form';

export default function RegisterProjectDialog({
  children,
  triggerLabel = 'Register a project',
  dialogTitle = 'Register a project',
  submitLabel = 'Register project',
  successText = 'Project registered.',
  triggerClassName = 'projectRegistrationTrigger',
  resetOnSuccess = true,
}: {
  children: ReactNode;
  triggerLabel?: string;
  dialogTitle?: string;
  submitLabel?: string;
  successText?: string;
  triggerClassName?: string;
  resetOnSuccess?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [saved, setSaved] = useState(false);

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
      <dialog ref={dialog} className="projectRegistrationDialog" aria-labelledby={titleId}>
        <h2 id={titleId}>{dialogTitle}</h2>
        <MutationForm
          operation="saveInventory"
          className="projectRegistrationFields"
          resetOnSuccess={resetOnSuccess}
          onSuccess={() => {
            dialog.current?.close();
            setSaved(true);
          }}
        >
          {children}
          <div className="projectRegistrationActions">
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
