"use client";

export function LoadError({ retry }: { retry: () => void }) {
  return (
    <div className="flex items-center justify-center gap-3 px-4 py-8 text-[13px] text-[color:var(--fg-muted)]">
      <span>Couldn&apos;t load the paper catalog.</span>
      <button type="button" onClick={retry} className="inline-flex h-8 items-center justify-center rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] px-3 text-[12px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]">
        Retry
      </button>
    </div>
  );
}
