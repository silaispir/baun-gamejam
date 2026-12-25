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
    return <div className="card mx-auto mt-10 max-w-md p-8 text-center"><h1 className="font-display text-[38px]">Erişim yok</h1><p className="mt-2 text-sm text-muted">Bu etkinlikte bir rolünüz bulunmuyor.</p></div>;
  }
  const phase = eventPhase(ctx.event);
  const at = STEP_INDEX[phase];
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-[15px] sm:hidden">{at === -1 ? (phase === "DRAFT" ? "Taslak, yayında değil" : "Henüz başlamadı") : at > 4 ? "Tüm aşamalar tamamlandı" : <>Aşama {at + 1}/5: <strong>{STEPS[at]}</strong></>}</p>
        <ol className="hidden min-w-0 items-stretch overflow-x-auto border-2 border-border bg-surface sm:flex" aria-label="Etkinlik aşamaları">
          {STEPS.map((s, i) => {
            const done = i < at, now = i === at;
            return (
              <li key={s} aria-current={now ? "step" : undefined} className={clsx("flex shrink-0 items-center gap-2 border-l-2 border-border px-3.5 py-2 text-[14px] first:border-l-0", now ? "phase-now font-bold" : done ? "" : "text-muted")}>
                {done && <Check className="h-3.5 w-3.5 text-success" strokeWidth={4} aria-label="tamamlandı" />}{s}
              </li>
            );
          })}
          {at === -1 && <li className="shrink-0 border-l-2 border-border px-3.5 py-2 text-[14px] font-semibold">{phase === "DRAFT" ? "Taslak, yayında değil" : "Henüz başlamadı"}</li>}
        </ol>
        <div className="flex flex-wrap items-center gap-1.5">
          {ctx.admin && <Badge tone="red">Yönetici</Badge>}
          {ctx.roles.map((r) => <Badge key={r}>{ROLE_LABEL[r]}</Badge>)}
          <Link href={`/etkinlik/${ctx.event.slug}${ctx.event.status === "DRAFT" ? "?onizleme=1" : ""}`} className="btn-ghost btn-sm">Etkinlik sayfası <ExternalLink className="h-3.5 w-3.5" aria-hidden /></Link>
        </div>
      </div>
      {children}
    </div>
  );
}
