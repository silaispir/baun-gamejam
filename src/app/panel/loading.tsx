/** Panel sayfaları yüklenirken iskelet görünüm (sunucu verisi beklenirken). */
export default function PanelLoading() {
  const block = "shimmer rounded-2xl bg-fg/[0.07]";
  return (
    <div role="status" aria-label="Yükleniyor">
      {/* Başlık: etiket hapı, başlık, açıklama, mercan çizgi */}
      <div className="relative mb-8 pb-6">
        <div className={`${block} h-6 w-28 !rounded-full`} />
        <div className={`${block} mt-4 h-10 w-80 max-w-full`} />
        <div className={`${block} mt-3 h-4 w-[30rem] max-w-full !rounded-full`} />
        <span className="absolute bottom-0 left-0 h-[3px] w-[72px] animate-pulse rounded-full bg-[rgb(var(--coral))]" aria-hidden />
      </div>
      {/* Mürekkep panel + yan kart */}
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="shimmer h-52 rounded-[24px] bg-[rgb(var(--mark-ink)/0.88)] dark:bg-white/[0.06]" />
        <div className="shimmer hidden h-52 rounded-[22px] bg-[rgb(var(--coral)/0.3)] lg:block" />
      </div>
      {/* Bölüm başlığı + karolar */}
      <div className="mt-10 flex items-center gap-3">
        <div className={`${block} h-3 w-6 !rounded-full`} />
        <div className={`${block} h-5 w-40 !rounded-full`} />
        <div className="h-px flex-1 bg-fg/10" />
      </div>
      <div className="mt-4 grid gap-3">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className={`${block} h-20 border border-fg/[0.06]`} style={{ animationDelay: `${i * 120}ms`, opacity: 1 - i * 0.18 }} />)}
      </div>
      <span className="sr-only">Yükleniyor…</span>
    </div>
  );
}
