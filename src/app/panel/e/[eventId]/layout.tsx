import { loadEventCtx } from "@/lib/event-context";
import { Badge } from "@/components/ui";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { ROLE_LABEL } from "@/lib/constants";
import Link from "next/link";
import { ExternalLink } from "lucide-react";

export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await loadEventCtx(eventId);
  if (!ctx.admin && ctx.roles.length === 0) {
    return <div className="card mx-auto mt-10 max-w-md p-8 text-center"><h1 className="text-xl font-semibold">Erişim yok</h1><p className="mt-2 text-sm text-muted">Bu etkinlikte bir rolünüz bulunmuyor.</p></div>;
  }
  const phase = eventPhase(ctx.event);
  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{ctx.event.name}</span>
        <Badge tone="brand">{PHASE_LABEL[phase]}</Badge>
        {ctx.admin && <Badge tone="red">Yönetici</Badge>}
        {ctx.roles.map((r) => <Badge key={r}>{ROLE_LABEL[r]}</Badge>)}
        <Link href={`/etkinlik/${ctx.event.slug}${ctx.event.status === "DRAFT" ? "?onizleme=1" : ""}`} className="link ml-auto inline-flex items-center gap-1 text-xs">Etkinlik sayfası <ExternalLink className="h-3 w-3" /></Link>
      </div>
      {children}
    </div>
  );
}
