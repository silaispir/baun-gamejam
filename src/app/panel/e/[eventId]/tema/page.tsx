import Link from "next/link";
import { Eye, Lock } from "lucide-react";
import { db } from "@/lib/db";
import { eventPage } from "@/lib/event-context";
import { fmtDateTime } from "@/lib/format";
import { ActionButton } from "@/components/ui/client";
import { Badge, PageHeader } from "@/components/ui";
import { ThemeEditor } from "@/components/events/ThemeEditor";
import { normalizeTheme } from "@/components/events/theme";
import { activateThemeAction } from "@/server/events";

export default async function ThemePage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ v?: string }> }) {
  const [{ eventId }, sp] = await Promise.all([params, searchParams]);
  const { event } = await eventPage(eventId, ["ORGANIZER"]);
  const themes = await db.eventTheme.findMany({ where: { eventId }, orderBy: { version: "desc" } });
  const base = themes.find((t) => t.id === sp.v) ?? themes.find((t) => t.isActive) ?? themes[0] ?? null;
  const archived = event.status === "ARCHIVED";

  return (
    <>
      <PageHeader title="Görsel tema" description="Her kayıt yeni bir tema versiyonudur; eski versiyonlar değiştirilmez ve silinmez. Arşiv sayfası etkinliğin kendi temasını korur." />
      {archived ? (
        <p role="status" className="mb-6 flex items-center gap-2 alert alert-brand text-sm text-brand"><Lock className="h-4 w-4" aria-hidden /> Arşivlenmiş etkinliğin teması değiştirilemez.</p>
      ) : (
        <section aria-labelledby="duzenleyici-baslik">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="duzenleyici-baslik">Tema düzenleyici</h2>{base && <span className="pop-in rounded-full bg-[rgb(var(--coral))] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[rgb(var(--mark-ink))]">v{base.version}</span>}</div>
          <ThemeEditor key={base?.id ?? "new"} eventId={eventId} base={normalizeTheme(base)} baseId={base?.id ?? null} baseVersion={base?.version ?? 0} eventName={event.name} />
        </section>
      )}

      <section className="mt-12" aria-labelledby="versiyon-baslik">
        <div className="sec-head"><span className="sec-no">{archived ? "01" : "02"}</span><h2 id="versiyon-baslik">Versiyon geçmişi</h2></div>
        <p className="-mt-1 mb-5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">{`${themes.length} versiyon`}</p>
        <ol className="tl">
          {themes.map((t, i) => (
            <li key={t.id} data-on={t.isActive ? "" : undefined} style={{ ["--i" as string]: Math.min(i, 8) }}>
              <div className={`tile flex flex-wrap items-center gap-x-4 gap-y-3 text-sm ${t.isActive ? "!border-[rgb(var(--coral)/0.6)]" : ""} ${t.id === base?.id && !archived ? "shadow-[0_0_0_3px_rgb(var(--coral)/0.14)]" : ""}`}>
                <span className="big-num w-14 text-[28px]">v{t.version}</span>
                <span className="flex -space-x-1.5" aria-hidden>{[t.primaryColor, t.accentColor, t.bgColor, t.textColor].map((c, j) => <span key={j} className="pop-in h-7 w-7 rounded-full border-2 border-[rgb(var(--surface))] shadow-[0_0_0_1px_rgb(var(--fg)/0.15)]" style={{ background: c, animationDelay: `${200 + j * 70}ms` }} />)}</span>
                {t.isActive && <Badge dot tone="green">Aktif</Badge>}
                <span className="text-muted">{t.font} · {t.layout}</span>
                <time className="font-mono text-[11px] text-muted">{fmtDateTime(t.createdAt)}</time>
                <span className="ml-auto flex flex-wrap gap-2">
                  <Link href={`/etkinlik/${event.slug}?onizleme=1&tema=${t.id}`} target="_blank" className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" aria-hidden /> Önizle</Link>
                  {!archived && <Link href={`/panel/e/${eventId}/tema?v=${t.id}`} className="btn-ghost btn-sm">Bunu temel al</Link>}
                  {!archived && !t.isActive && <ActionButton action={activateThemeAction} fields={{ eventId, themeId: t.id }} className="btn-primary btn-sm" confirm={`v${t.version} teması aktif edilsin mi? Herkese açık sayfa bu temayı kullanacak.`}>Aktif yap</ActionButton>}
                </span>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
