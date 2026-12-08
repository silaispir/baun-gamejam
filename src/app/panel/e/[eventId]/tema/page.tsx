import Link from "next/link";
import { Eye, Lock } from "lucide-react";
import { db } from "@/lib/db";
import { eventPage } from "@/lib/event-context";
import { fmtDateTime } from "@/lib/format";
import { ActionButton } from "@/components/ui/client";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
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
        <p role="status" className="mb-6 flex items-center gap-2 rounded-xl border border-brand/25 bg-brand/10 px-4 py-3 text-sm text-brand"><Lock className="h-4 w-4" aria-hidden /> Arşivlenmiş etkinliğin teması değiştirilemez.</p>
      ) : (
        <ThemeEditor key={base?.id ?? "new"} eventId={eventId} base={normalizeTheme(base)} baseId={base?.id ?? null} baseVersion={base?.version ?? 0} eventName={event.name} />
      )}

      <Card className="mt-8">
        <CardHeader title="Versiyon geçmişi" description={`${themes.length} versiyon`} />
        <ul className="divide-y divide-border">
          {themes.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
              <span className="flex gap-1" aria-hidden>{[t.primaryColor, t.accentColor, t.bgColor, t.textColor].map((c, i) => <span key={i} className="h-5 w-5 rounded-full border border-border" style={{ background: c }} />)}</span>
              <span className="font-semibold">v{t.version}</span>
              {t.isActive && <Badge tone="green">Aktif</Badge>}
              <span className="text-muted">{t.font} · {t.layout}</span>
              <time className="text-xs text-muted">{fmtDateTime(t.createdAt)}</time>
              <span className="ml-auto flex flex-wrap gap-2">
                <Link href={`/etkinlik/${event.slug}?onizleme=1&tema=${t.id}`} target="_blank" className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" aria-hidden /> Önizle</Link>
                {!archived && <Link href={`/panel/e/${eventId}/tema?v=${t.id}`} className="btn-ghost btn-sm">Bunu temel al</Link>}
                {!archived && !t.isActive && <ActionButton action={activateThemeAction} fields={{ eventId, themeId: t.id }} className="btn-primary btn-sm" confirm={`v${t.version} teması aktif edilsin mi? Herkese açık sayfa bu temayı kullanacak.`}>Aktif yap</ActionButton>}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
