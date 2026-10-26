export function FeedShortcutsHelp() {
  return (
    <div id="feed-shortcuts-help" role="region" aria-label="Feed keyboard shortcuts" className="absolute right-0 z-20 mt-2 w-64 rounded-md border border-[color:var(--border-strong)] bg-[color:var(--bg)] p-4 text-left text-[12px] text-[color:var(--fg-muted)] shadow-lg">
      <p className="mb-3 font-semibold text-[color:var(--fg)]">Feed keyboard shortcuts</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        {[["j / k", "Next / previous paper"], ["s", "Toggle saved"], ["o", "Open source in new tab"], ["Enter", "Open paper dossier"], ["/", "Focus search"], ["?", "Toggle shortcuts"], ["Escape", "Close shortcuts"]].map(([key, action]) => (
          <div key={key} className="contents"><dt><kbd>{key}</kbd></dt><dd>{action}</dd></div>
        ))}
      </dl>
    </div>
  );
}
