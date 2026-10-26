export function LoadingRows() {
  return (
    <div className="divide-y divide-[color:var(--divider)]">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="px-4 py-4 sm:px-6">
          <div className="h-3 w-16 rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-3 h-4 w-3/4 rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-2 h-3 w-1/2 rounded bg-[color:var(--chip-default-bg)]" />
        </div>
      ))}
    </div>
  );
}
