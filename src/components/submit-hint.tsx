export function SubmitHint({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="text-center text-sm text-ink-muted" aria-live="polite">
      {children}
    </p>
  );
}
