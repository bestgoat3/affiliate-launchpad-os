'use client';

/** Submit button for deleting a sub-link. Asks first, since a deleted link stops working for anyone who already has it. */
export default function ConfirmDeleteButton({ label }: { label?: string }) {
  return (
    <button
      className="btn-ghost btn-sm !px-2.5 sm:!px-3.5"
      title="Delete this link"
      aria-label={label ? `Delete ${label}` : 'Delete link'}
      onClick={(e) => {
        if (!window.confirm('Delete this link? Anyone who already has it will hit a dead link, and its past clicks will show under "Main link".')) e.preventDefault();
      }}
    >
      {/* Trash icon on phones so the four buttons stay on one row; the word shows on wider screens. */}
      <svg aria-hidden viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="sm:hidden"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
      <span className="hidden sm:inline">Delete</span>
    </button>
  );
}
