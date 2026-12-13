export function SubmitHint({ children }: { children?: React.ReactNode }) {
  return (
    <p className="min-h-5 text-center text-sm text-ink-muted" aria-live="polite">
      {children}
    </p>
  );
}
