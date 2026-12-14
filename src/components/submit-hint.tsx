export function SubmitHint({ id, children }: { id?: string; children?: React.ReactNode }) {
  return (
    <p id={id} className="min-h-5 text-center text-sm text-ink-muted" aria-live="polite">
      {children}
    </p>
  );
}
