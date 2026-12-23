export function ConversationSkeletonList() {
  return (
    <div className="space-y-1 px-2 py-2" aria-busy="true" aria-label="Loading conversations">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl px-2.5 py-2.5">
          <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-[#182229]" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="h-3.5 w-28 animate-pulse rounded bg-[#182229]" />
              <div className="h-2.5 w-10 animate-pulse rounded bg-[#182229]" />
            </div>
            <div className="h-3 w-44 animate-pulse rounded bg-[#182229]/70" />
          </div>
        </div>
      ))}
    </div>
  );
}
