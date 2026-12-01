'use client';

/** Submit button for deleting a sub-link. Asks first, since a deleted link stops working for anyone who already has it. */
export default function ConfirmDeleteButton({ label }: { label?: string }) {
  return (
    <button
      className="btn-ghost btn-sm"
      aria-label={label ? `Delete ${label}` : 'Delete link'}
      onClick={(e) => {
        if (!window.confirm('Delete this link? Anyone who already has it will hit a dead link, and its past clicks will show under "Main link".')) e.preventDefault();
      }}
    >
      Delete
    </button>
  );
}
