import Link from "next/link";
import { Gavel } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { eligibleGames } from "@/server/results";

export const metadata = { title: "Jüri değerlendirme" };

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["JURY"]);
  const { items } = await eligibleGames(eventId);
  // Jüri yalnızca kendi incelemelerini okur
  const mine = await db.juryReview.findMany({ where: { juryId: ctx.user.id, game: { eventId } } });
  const status = new Map(mine.map((r) => [r.gameId, r.status]));
  const done = items.filter((i) => status.get(i.game.id) === "SUBMITTED").length;
  const criteria = await db.criterion.count({ where: { eventId, scope: "JURY" } });

  return (
    <>
      <PageHeader title="Jüri değerlendirme" description="Her oyunun kesinleştirilmiş sürümünü oynayın ve kriterlere göre puanlayın. Gönderilen değerlendirmeler değiştirilemez." />
      <Card className="mb-6">
        <CardBody>
          <div className="mb-2 flex items-center justify-between text-sm"><span className="font-medium">İlerleme</span><span className="text-muted">{done} / {items.length} gönderildi</span></div>
          <ProgressBar value={items.length ? (done / items.length) * 100 : 0} tone="success" />
        </CardBody>
      </Card>
      {criteria === 0 && <p className="mb-4 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">Organizatör henüz jüri kriterlerini tanımlamadı; puanlama kriterler eklenince açılır.</p>}
      {items.length === 0 ? (
        <EmptyState icon={<Gavel className="h-5 w-5" />} title="Değerlendirilecek oyun yok" description="Takımlar kesin sürümlerini belirledikten (veya teslim süresi bittikten) sonra oyunlar burada listelenir." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => {
            const st = status.get(i.game.id);
            return (
              <Link key={i.game.id} href={`/panel/e/${eventId}/juri/${i.game.id}`} className="card p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{i.game.title}</h3>
                  <Badge tone={st === "SUBMITTED" ? "green" : st === "DRAFT" ? "yellow" : "gray"}>{st === "SUBMITTED" ? "Gönderildi" : st === "DRAFT" ? "Taslak" : "Bekliyor"}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted">{i.teamName} • v{i.finalVersion}</p>
                <p className="mt-3 text-xs text-muted">{i.game.genre} • {i.game.engine}</p>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
