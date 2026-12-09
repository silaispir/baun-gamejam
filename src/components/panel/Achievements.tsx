import { Award, CalendarCheck, Flag, Lock, NotebookPen, Palette, Rocket, ScrollText, Sparkles, Trophy, Users, Vote } from "lucide-react";
import { cn } from "@/components/ui";

const ICONS = { Users, Palette, CalendarCheck, Sparkles, NotebookPen, Rocket, Flag, Trophy, ScrollText, Vote, Award } as const;

export type Achievement = {
  key: string; icon: keyof typeof ICONS; title: string;
  /** Kazanıldıysa ne yapıldığı, kazanılmadıysa nasıl kazanılacağı */
  earnedText: string; howTo: string; earned: boolean;
  /** 0–1 arası ilerleme (kısmen tamamlanan rozetler için) */
  progress?: number;
};

/** Katılımcının etkinlikteki başarımları. Tümü gerçek kayıtlardan hesaplanır (yoklama, takım, teslim, devlog, oy, belge, ödül). */
export function Achievements({ items }: { items: Achievement[] }) {
  const earned = items.filter((a) => a.earned).length;
  return (
    <section aria-labelledby="basarimlar" className="mb-8">
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 id="basarimlar" className="eyebrow">Başarımlar</h2>
        <span className="font-mono text-xs tabular-nums text-muted">{earned} / {items.length} kazanıldı</span>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <div className="bar-fill h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (earned / items.length) * 100)}%` }} />
      </div>
      <ul className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((a) => {
          const Icon = ICONS[a.icon];
          return (
            <li key={a.key} title={a.earned ? a.earnedText : `Nasıl kazanılır: ${a.howTo}`}
              className={cn("card flex flex-col items-start p-4", a.earned ? "badge-earned" : "bg-surface-2/40")}>
              <span className={cn("grid h-10 w-10 place-items-center rounded-xl border",
                a.earned ? "border-accent/30 bg-accent/10 text-accent" : "border-border bg-surface text-muted/70")}>
                {a.earned ? <Icon className="h-5 w-5" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
              </span>
              <p className={cn("mt-3 text-sm font-semibold leading-tight", !a.earned && "text-muted")}>{a.title}</p>
              <p className="mt-1 text-xs leading-snug text-muted">{a.earned ? a.earnedText : a.howTo}</p>
              {!a.earned && a.progress !== undefined && a.progress > 0 && (
                <div className="mt-auto w-full pt-3" aria-label={`İlerleme %${Math.round(a.progress * 100)}`}>
                  <div className="h-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-fg/40" style={{ width: `${Math.min(100, a.progress * 100)}%` }} /></div>
                </div>
              )}
              <span className="sr-only">{a.earned ? "(kazanıldı)" : "(henüz kazanılmadı)"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
