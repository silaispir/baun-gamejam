import Link from "next/link";
import { Check, ExternalLink } from "lucide-react";
import { clsx } from "clsx";
import { loadEventCtx } from "@/lib/event-context";
import { Badge } from "@/components/ui";
import { eventPhase, type EventPhase } from "@/lib/settings";
import { ROLE_LABEL } from "@/lib/constants";

const STEPS = ["Başvuru", "Seçim", "Eğitim kampı", "Game Jam", "Sonuçlar"];
const STEP_INDEX: Record<EventPhase, number> = { DRAFT: -1, UPCOMING: -1, APPLICATION: 0, SELECTION: 1, TRAINING: 2, JAM: 3, JUDGING: 4, COMPLETED: 5, ARCHIVED: 5 };

export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await loadEventCtx(eventId);
  if (!ctx.admin && ctx.roles.length === 0) {
    return <div className="card mx-auto mt-10 max-w-md p-8 text-center"><h1 className="text-xl font-semibold">Erişim yok</h1><p className="mt-2 text-sm text-muted">Bu etkinlikte bir rolünüz bulunmuyor.</p></div>;
  }
  const phase = eventPhase(ctx.event);
  const at = STEP_INDEX[phase];
  return (
    <div>
      <div className="phase-bar mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-full border border-fg/10 bg-surface px-3 py-2 max-sm:rounded-2xl max-sm:px-4 max-sm:py-3">
        <p className="basis-full text-[13px] sm:hidden">{at === -1 ? <Badge tone="gray">{phase === "DRAFT" ? "Taslak" : "Henüz başlamadı"}</Badge> : at > 4 ? <span className="font-medium text-success">Tüm aşamalar tamamlandı</span> : <><span className="font-mono text-[11px] text-muted">Aşama {at + 1}/5 · </span><span className="font-semibold text-[rgb(var(--coral-text))]">{STEPS[at]}</span></>}</p>
        <ol className="hidden min-w-0 basis-full items-center gap-1 overflow-x-auto [scrollbar-width:none] sm:flex xl:basis-0 xl:flex-1" aria-label="Etkinlik aşamaları">
          {STEPS.map((s, i) => {
            const done = i < at, now = i === at;
            return (
              <li key={s} className="flex shrink-0 items-center gap-1" aria-current={now ? "step" : undefined}>
                <span className={clsx("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px]", now ? "phase-now bg-[rgb(var(--coral))] font-semibold text-[rgb(var(--mark-ink))]" : done ? "text-fg/80" : "text-muted/70")}>
                  <span className={clsx("grid h-[18px] w-[18px] place-items-center rounded-full border font-mono text-[9.5px]",
                    done ? "border-success bg-success text-white" : now ? "border-[rgb(var(--mark-ink))] bg-[rgb(var(--mark-ink))] text-[rgb(var(--coral))]" : "border-border text-muted")}>
                    {done ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : i + 1}
                  </span>
                  {s}
                </span>
                {i < STEPS.length - 1 && <span className={clsx("h-px w-3 sm:w-5", done ? "bg-success/60" : "bg-border")} aria-hidden />}
              </li>
            );
          })}
          {at === -1 && <li className="ml-2 shrink-0"><Badge tone="gray">{phase === "DRAFT" ? "Taslak — yayında değil" : "Henüz başlamadı"}</Badge></li>}
        </ol>
        <div className="flex flex-wrap items-center gap-1.5 xl:justify-end">
          {ctx.admin && <Badge tone="red">Yönetici</Badge>}
          {ctx.roles.map((r) => <Badge key={r}>{ROLE_LABEL[r]}</Badge>)}
          <Link href={`/etkinlik/${ctx.event.slug}${ctx.event.status === "DRAFT" ? "?onizleme=1" : ""}`} className="btn-ghost btn-sm ml-1">Etkinlik sayfası <ExternalLink className="h-3 w-3" aria-hidden /></Link>
        </div>
      </div>
      {children}
    </div>
  );
}
