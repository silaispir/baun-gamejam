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
        <p className="flex items-center gap-2 rounded-xl border border-success/25 bg-success/10 px-3 py-2 text-sm text-success"><Lock className="h-4 w-4" /> Bu değerlendirme gönderildi ve artık değiştirilemez.</p>
      )}
      <div className="space-y-4">
        {criteria.map((c) => {
          const v = vals[c.id] ?? "";
          const n = Number(v);
          const bad = v !== "" && (!Number.isInteger(n) || n < c.minScore || n > c.maxScore);
          return (
            <div key={c.id} className="rounded-xl border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={`s-${c.id}`} className="font-medium">{c.name}</label>
                <span className="text-xs text-muted">Aralık {c.minScore}–{c.maxScore} • ağırlık {c.weight}</span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <input type="range" min={c.minScore} max={c.maxScore} step={1} value={v === "" ? c.minScore : Math.min(c.maxScore, Math.max(c.minScore, n || c.minScore))}
                  disabled={locked} onChange={(e) => setVals((p) => ({ ...p, [c.id]: e.target.value }))} className="h-2 w-full cursor-pointer accent-[rgb(var(--brand))]" aria-label={`${c.name} kaydırıcı`} />
                <input id={`s-${c.id}`} name={`score_${c.id}`} type="number" inputMode="numeric" min={c.minScore} max={c.maxScore} step={1} value={v} disabled={locked}
                  onChange={(e) => setVals((p) => ({ ...p, [c.id]: e.target.value }))} className="input !w-24 text-center" placeholder="—" aria-invalid={bad} />
              </div>
              {bad && <p className="mt-1 text-xs text-danger" role="alert">Puan {c.minScore}–{c.maxScore} aralığında tam sayı olmalı.</p>}
            </div>
          );
        })}
      </div>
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
      {state && !state.ok && <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}</p>}
      {state?.ok && <p role="status" className="flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 px-3 py-2 text-sm text-success"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.message}</p>}
    </form>
  );
}
