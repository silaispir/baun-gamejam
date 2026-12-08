/** Panel sayfaları yüklenirken iskelet görünüm (sunucu verisi beklenirken). */
export default function PanelLoading() {
  return (
    <div className="animate-pulse" role="status" aria-label="Yükleniyor">
      <div className="h-3 w-24 rounded bg-surface-2" />
      <div className="mt-3 h-8 w-72 max-w-full rounded bg-surface-2" />
      <div className="mt-3 h-4 w-[28rem] max-w-full rounded bg-surface-2" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 rounded-xl border border-border bg-surface" />)}
      </div>
      <div className="mt-6 h-72 rounded-xl border border-border bg-surface" />
      <span className="sr-only">Yükleniyor…</span>
    </div>
  );
}
