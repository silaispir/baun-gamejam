/** Panel sayfaları yüklenirken iskelet görünüm: pencereler sırayla yanar. */
export default function PanelLoading() {
  return (
    <div role="status" aria-label="Yükleniyor" className="grid min-h-[50vh] place-items-center">
      <div>
        <div className="mx-auto grid w-fit grid-cols-4 gap-2 bg-night p-3" aria-hidden>
          {Array.from({ length: 8 }, (_, i) => <span key={i} className="shimmer h-6 w-5 bg-lamp" style={{ animationDelay: `${(i * 5 % 8) * 180}ms` }} />)}
        </div>
        <p className="mt-4 text-center text-[16px] font-medium">Yükleniyor…</p>
      </div>
    </div>
  );
}
