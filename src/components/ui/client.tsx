"use client";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, CheckCircle2, AlertCircle, Moon, Sun, Copy, Check } from "lucide-react";
import { clsx } from "clsx";
import type { ActionResult } from "@/lib/errors";

export type FormAction = (prev: ActionResult<unknown> | null, fd: FormData) => Promise<ActionResult<unknown>>;

export function SubmitButton({ children, className = "btn-primary", pendingText }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/**
 * Server action formu: yükleniyor / hata / başarı durumlarını tek yerden yönetir.
 * `confirm` verilirse gönderimden önce kullanıcı onayı istenir (kritik işlemler).
 */
export function ActionForm({ action, children, className, resetOnSuccess, confirm: confirmText, showSuccess = true }: {
  action: FormAction; children: ReactNode; className?: string; resetOnSuccess?: boolean; confirm?: string; showSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      onSubmit={(e) => { if (confirmText && !window.confirm(confirmText)) e.preventDefault(); }}
      noValidate={false}
    >
      {children}
      {state && !state.ok && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </p>
      )}
      {state?.ok && showSuccess && state.message && (
        <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 px-3 py-2 text-sm text-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.message}
        </p>
      )}
    </form>
  );
}

/** Tek tıklık işlem butonu (gizli alanlarla), isteğe bağlı onay. */
export function ActionButton({ action, fields, children, className = "btn-secondary btn-sm", confirm }: {
  action: FormAction; fields?: Record<string, string>; children: ReactNode; className?: string; confirm?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="inline-flex flex-col" onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {fields && Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton className={className}>{children}</SubmitButton>
      {state && !state.ok && <span role="alert" className="mt-1 max-w-[220px] text-xs text-danger">{state.error}</span>}
    </form>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("theme", next ? "dark" : "light"); } catch {}
    setDark(next);
  };
  return (
    <button onClick={toggle} className="btn-ghost h-9 w-9 !p-0" aria-label={dark ? "Açık temaya geç" : "Koyu temaya geç"} title="Tema">
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function Countdown({ to, className, label }: { to: string; className?: string; label?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const diff = Math.max(0, new Date(to).getTime() - (now ?? Date.now()));
  const parts = [
    { v: Math.floor(diff / 864e5), l: "gün" },
    { v: Math.floor((diff / 36e5) % 24), l: "saat" },
    { v: Math.floor((diff / 6e4) % 60), l: "dk" },
    { v: Math.floor((diff / 1e3) % 60), l: "sn" },
  ];
  return (
    <div className={className} aria-live="off">
      {label && <div className="eyebrow mb-2 !text-current opacity-70">{label}</div>}
      <div className="flex items-end gap-1 font-mono tabular-nums">
        {parts.map((p, i) => (
          <div key={p.l} className="flex items-end gap-1">
            {i > 0 && <span className="pb-4 text-xl opacity-30">:</span>}
            <div className="text-center">
              <div className="text-3xl font-semibold leading-none tracking-tight sm:text-4xl" suppressHydrationWarning>{now === null ? "--" : String(p.v).padStart(2, "0")}</div>
              <div className="mt-1.5 text-[10px] uppercase tracking-[0.16em] opacity-60">{p.l}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CopyButton({ text, className }: { text: string; className?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className={clsx("btn-ghost btn-sm", className)} onClick={() => { navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); }} aria-label="Kopyala">
      {ok ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

/** Dosya seçici: boyut ön kontrolü (sunucu yine de kontrol eder) ve seçilen dosya adını gösterir. */
export function FileInput({ name, accept, maxMb, required, id }: { name: string; accept?: string; maxMb: number; required?: boolean; id?: string }) {
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <input id={id} type="file" name={name} accept={accept} required={required}
        className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand hover:file:bg-brand/20"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return setInfo(null);
          if (f.size > maxMb * 1024 * 1024) { setErr(`Dosya ${maxMb} MB sınırını aşıyor.`); e.target.value = ""; setInfo(null); return; }
          setErr(null); setInfo(`${f.name} • ${(f.size / 1024 / 1024).toFixed(2)} MB`);
        }} />
      {info && <p className="mt-1 text-xs text-muted">{info}</p>}
      {err && <p className="mt-1 text-xs text-danger" role="alert">{err}</p>}
    </div>
  );
}
