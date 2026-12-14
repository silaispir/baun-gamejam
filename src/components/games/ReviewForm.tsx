"use client";
import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Lock } from "lucide-react";
import { saveReview } from "@/server/jury";

type Crit = { id: string; name: string; weight: number; minScore: number; maxScore: number; value: number | null };

export function ReviewForm({ eventId, gameId, criteria, feedback, locked }: { eventId: string; gameId: string; criteria: Crit[]; feedback: string; locked: boolean }) {
  const [state, action, pending] = useActionState(saveReview, null);
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(criteria.map((c) => [c.id, c.value === null ? "" : String(c.value)])));
  const [intent, setIntent] = useState<"draft" | "submit">("draft");

  return (
    <form
      action={action}
      onSubmit={(e) => {
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const i = submitter?.value === "submit" ? "submit" : "draft";
        setIntent(i);
        if (i === "submit" && !window.confirm("Değerlendirmeyi göndermek üzeresiniz. Gönderildikten sonra puanlar ve geri bildirim DEĞİŞTİRİLEMEZ. Emin misiniz?")) e.preventDefault();
      }}
      className="space-y-5"
    >
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="gameId" value={gameId} />
      {locked && (
        <p className="flex items-center gap-2 alert alert-success text-sm text-success"><Lock className="h-4 w-4" /> Bu değerlendirme gönderildi ve artık değiştirilemez.</p>
      )}
      <ol className="stagger space-y-3">
        {criteria.map((c, i) => {
          const v = vals[c.id] ?? "";
          const n = Number(v);
          const bad = v !== "" && (!Number.isInteger(n) || n < c.minScore || n > c.maxScore);
          const fill = v === "" || bad || c.maxScore <= c.minScore ? 0 : ((n - c.minScore) / (c.maxScore - c.minScore)) * 100;
          return (
            <li key={c.id} className={`rounded-2xl border p-4 transition-colors duration-200 ${bad ? "border-danger/50 bg-danger/[0.04]" : v !== "" ? "border-[rgb(var(--coral)/0.45)] bg-[rgb(var(--coral)/0.05)]" : "border-border"}`} style={{ ["--i" as string]: Math.min(i, 8) }}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-baseline gap-2.5">
                  <span className="font-mono text-[11px] text-[rgb(var(--coral-deep))]" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                  <label htmlFor={`s-${c.id}`} className="font-display text-[16px] font-semibold tracking-tight">{c.name}</label>
                </div>
                <input id={`s-${c.id}`} name={`score_${c.id}`} type="number" inputMode="numeric" min={c.minScore} max={c.maxScore} step={1} value={v} disabled={locked}
                  onChange={(e) => setVals((p) => ({ ...p, [c.id]: e.target.value }))} className="input !w-20 shrink-0 text-center font-display text-[17px] font-semibold tabular-nums" placeholder="—" aria-invalid={bad} />
              </div>
              <input type="range" min={c.minScore} max={c.maxScore} step={1} value={v === "" ? c.minScore : Math.min(c.maxScore, Math.max(c.minScore, n || c.minScore))}
                disabled={locked} onChange={(e) => setVals((p) => ({ ...p, [c.id]: e.target.value }))} className="mt-3 h-2 w-full cursor-pointer accent-[rgb(var(--coral))]" aria-label={`${c.name} kaydırıcı`} />
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className="h-full rounded-full bg-[rgb(var(--coral))] transition-[width] duration-300 ease-out" style={{ width: `${fill}%` }} /></div>
              <p className="mt-2 font-mono text-[10.5px] uppercase tracking-wider text-muted">Aralık {c.minScore}–{c.maxScore} • ağırlık {c.weight}</p>
              {bad && <p className="mt-1 text-xs text-danger" role="alert">Puan {c.minScore}–{c.maxScore} aralığında tam sayı olmalı.</p>}
            </li>
          );
        })}
      </ol>
      <div>
        <label htmlFor="feedback" className="label">Yazılı geri bildirim</label>
        <textarea id="feedback" name="feedback" rows={5} maxLength={4000} defaultValue={feedback} disabled={locked} className="input" placeholder="Güçlü yönler, geliştirilebilecek noktalar…" />
      </div>
      {!locked && (
        <div className="flex flex-wrap gap-2">
          <button type="submit" name="intent" value="draft" className="btn-secondary" disabled={pending}>
            {pending && intent === "draft" && <Loader2 className="h-4 w-4 animate-spin" />} Taslak kaydet
          </button>
          <button type="submit" name="intent" value="submit" className="btn-primary" disabled={pending}>
            {pending && intent === "submit" && <Loader2 className="h-4 w-4 animate-spin" />} Gönder
          </button>
        </div>
      )}
      {state && !state.ok && <p role="alert" className="flex items-start gap-2 alert alert-danger text-sm text-danger"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}</p>}
      {state?.ok && <p role="status" className="flex items-start gap-2 alert alert-success text-sm text-success"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.message}</p>}
    </form>
  );
}
