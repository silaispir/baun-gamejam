"use client";

import { useEffect, useRef, useState } from "react";
import { Award, CalendarCheck, Check, ClipboardList, Gamepad2, Gavel, GraduationCap, LayoutDashboard, Lock, NotebookPen, Palette, QrCode, Rocket, Users, Wallet } from "lucide-react";

const ROLES = [
  {
    key: "katilimci", label: "Katılımcı", icon: Gamepad2, title: "Başvur, takımını bul, oyununu yayınla.",
    points: ["Transkriptle tek adımda başvuru", "QR ile yoklama ve devam durumu", "Görev panosu ve Devlog'lu takım alanı", "Sürümlü oyun teslimi, başarımlar ve belgeler"],
  },
  {
    key: "organizator", label: "Organizatör", icon: LayoutDashboard, title: "Etkinliği uçtan uca tek ekrandan yönet.",
    points: ["Etkinlik, tema ve takvim düzenleyici", "Bağımsız puanlama ile şeffaf seçim", "Dengeli (karma) takım oluşturma", "Bütçe, hakediş ve raporlar"],
  },
  {
    key: "egitmen", label: "Eğitmen", icon: GraduationCap, title: "Oturumunu aç, QR'ı göster, gerisi otomatik.",
    points: ["Oturum takvimi ve materyaller", "Süreli QR kodla yoklama", "Saatten otomatik hakediş", "Takımlardan gelen destek talepleri"],
  },
  {
    key: "juri", label: "Jüri", icon: Gavel, title: "Oyunu tarayıcıda oyna, ağırlıklı kriterlerle puanla.",
    points: ["Teslim edilen oyunlar güvenli korumalı alanda", "Ağırlıklı kriterlerle puan ve yorum", "İlk 3 ödülü puanlardan otomatik atanır", "Sonuç tablosu ve yayın"],
  },
] as const;

const CYCLE = 7000;

/** Rollere göre ekranlar: sekmeler kendi kendine ilerler (üstüne gelince durur), klavyeyle gezilebilir (ARIA sekme deseni). */
export function RoleShowcase() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [auto, setAuto] = useState(true);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const bar = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setAuto(false);
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!auto || paused || !inView) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = (t - t0) / CYCLE;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, k)})`;
      if (k >= 1) setI((v) => (v + 1) % ROLES.length);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [i, auto, paused, inView]);

  const choose = (k: number) => { setI(k); setAuto(false); if (bar.current) bar.current.style.transform = "scaleX(0)"; };
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const k = (i + d + ROLES.length) % ROLES.length;
    choose(k); tabs.current[k]?.focus();
  };
  const r = ROLES[i];

  return (
    <div ref={root} onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}>
      <div role="tablist" aria-label="Roller" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap" onKeyDown={onKey}>
        {ROLES.map((x, k) => (
          <button key={x.key} ref={(b) => { tabs.current[k] = b; }} role="tab" id={`rol-${x.key}`} aria-selected={k === i} aria-controls={`rolp-${x.key}`} tabIndex={k === i ? 0 : -1}
            onClick={() => choose(k)}
            className={`role-tab relative shrink-0 overflow-hidden rounded-xl border px-4 py-2.5 text-sm font-medium ${k === i ? "border-fg/15 bg-surface text-fg shadow-card" : "border-transparent text-muted hover:bg-surface/70 hover:text-fg"}`}>
            <span className="relative z-10 inline-flex items-center gap-2"><x.icon className="h-4 w-4" aria-hidden />{x.label}</span>
            {k === i && auto && <span ref={bar} className="absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-brand" aria-hidden />}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`rolp-${r.key}`} aria-labelledby={`rol-${r.key}`} className="mt-8 grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] [&>*]:min-w-0">
        <div key={r.key} className="role-copy">
          <h3 className="font-display text-[30px] font-semibold leading-tight tracking-tight sm:text-[36px]">{r.title}</h3>
          <ul className="mt-6 space-y-3">
            {r.points.map((p, k) => (
              <li key={p} className="role-point flex items-start gap-3 text-[15px]" style={{ animationDelay: `${100 + k * 70}ms` }}>
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand text-brand-fg"><Check className="h-3 w-3" aria-hidden /></span>{p}
              </li>
            ))}
          </ul>
        </div>
        <div key={`s${r.key}`} className="role-screen">
          <Screen role={r.key} />
        </div>
      </div>
    </div>
  );
}

function Frame({ title, nav, children }: { title: string; nav: { icon: React.ElementType; label: string; on?: boolean }[]; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_30px_70px_-30px_rgb(15_23_42/0.35)]" aria-hidden>
      <div className="flex items-center gap-1.5 border-b border-border bg-surface-2/60 px-3.5 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 truncate rounded-md bg-bg px-2.5 py-0.5 font-mono text-[10.5px] text-muted">baun-gamejam.onrender.com/panel</span>
      </div>
      <div className="grid sm:grid-cols-[160px_1fr]">
        <div className="hidden space-y-0.5 bg-[#0b1120] p-2.5 text-[11.5px] text-slate-400 sm:block">
          <div className="mb-2 flex items-center gap-2 px-1.5 py-1 text-white"><span className="grid h-5 w-5 place-items-center rounded bg-brand text-[9px] font-bold">K</span><span className="truncate font-medium">Kış Kampı 2026</span></div>
          {nav.map((n) => (
            <div key={n.label} className={`flex items-center gap-2 rounded-md px-1.5 py-1.5 ${n.on ? "bg-white/10 text-white" : ""}`}><n.icon className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{n.label}</span></div>
          ))}
        </div>
        <div className="min-h-[300px] min-w-0 bg-bg p-4">
          <div className="mb-3 font-display text-[15px] font-semibold">{title}</div>
          {children}
        </div>
      </div>
    </div>
  );
}

function Screen({ role }: { role: (typeof ROLES)[number]["key"] }) {
  const tile = "rounded-xl border border-border bg-surface p-3";
  if (role === "katilimci") return (
    <Frame title="Genel bakış" nav={[{ icon: LayoutDashboard, label: "Genel bakış", on: true }, { icon: CalendarCheck, label: "Devam durumu" }, { icon: Users, label: "Takımım" }, { icon: Rocket, label: "Oyun teslimi" }, { icon: Award, label: "Belgelerim" }]}>
      <div className="grid grid-cols-3 gap-2.5">
        <div className={`${tile} s-in`} style={{ animationDelay: "60ms" }}>
          <div className="text-[10px] uppercase tracking-wide text-muted">Devam</div>
          <div className="mt-2 flex items-center gap-2"><Ring v={92} /><span className="font-display text-lg font-semibold">%92</span></div>
        </div>
        <div className={`${tile} s-in`} style={{ animationDelay: "120ms" }}><div className="text-[10px] uppercase tracking-wide text-muted">Takım</div><div className="mt-2 text-[13px] font-semibold">Piksel Korsanları</div><div className="mt-1 flex -space-x-1.5">{["bg-sky-400", "bg-amber-400", "bg-rose-400", "bg-emerald-400"].map((c) => <span key={c} className={`h-5 w-5 rounded-full border-2 border-surface ${c}`} />)}</div></div>
        <div className={`${tile} s-in`} style={{ animationDelay: "180ms" }}><div className="text-[10px] uppercase tracking-wide text-muted">Teslim</div><div className="mt-2 font-display text-lg font-semibold">v3</div><div className="text-[11px] text-success">Jüriye sunuldu</div></div>
      </div>
      <div className={`${tile} s-in mt-2.5`} style={{ animationDelay: "240ms" }}>
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wide text-muted"><span>Başarımlar</span><span className="normal-case tracking-normal">6 / 10</span></div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {[Users, Palette, CalendarCheck, NotebookPen, Rocket, Award, null, null, null, null].map((I, k) => (
            <span key={k} className={`badge-pop grid h-8 w-8 place-items-center rounded-lg border ${I ? "border-accent/30 bg-accent/10 text-accent" : "border-border text-muted/60"}`} style={{ animationDelay: `${300 + k * 50}ms` }}>
              {I ? <I className="h-4 w-4" /> : <Lock className="h-3 w-3" />}
            </span>
          ))}
        </div>
      </div>
    </Frame>
  );
  if (role === "organizator") return (
    <Frame title="Başvurular · seçim" nav={[{ icon: LayoutDashboard, label: "Genel bakış" }, { icon: ClipboardList, label: "Başvurular", on: true }, { icon: Users, label: "Takımlar" }, { icon: Palette, label: "Tema" }, { icon: Wallet, label: "Bütçe" }]}>
      <div className="mb-2.5 flex gap-1.5">{["Tümü 65", "Asil 40", "Yedek 12"].map((c, k) => <span key={c} className={`rounded-md border px-2 py-0.5 text-[11px] ${k === 0 ? "border-fg/20 bg-surface font-medium" : "border-border text-muted"}`}>{c}</span>)}</div>
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {[["Aday 01", 91, "Asil"], ["Aday 02", 87, "Asil"], ["Aday 03", 79, "Asil"], ["Aday 04", 64, "Yedek"], ["Aday 05", 58, "Yedek"]].map(([n, v, st], k) => (
          <div key={n as string} className="s-in flex items-center gap-3 border-b border-border px-3 py-2 text-[12px] last:border-0" style={{ animationDelay: `${60 + k * 60}ms` }}>
            <span className="w-14 shrink-0 font-medium">{n}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2"><div className="mock-bar h-full rounded-full bg-brand" style={{ width: `${v}%`, animationDelay: `${120 + k * 60}ms` }} /></div>
            <span className="w-6 text-right font-mono tabular-nums">{v}</span>
            <span className={`w-12 rounded px-1.5 py-0.5 text-center text-[10px] font-medium ${st === "Asil" ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>{st}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
  if (role === "egitmen") return (
    <Frame title="Yoklama · Unity ile 2D platform" nav={[{ icon: LayoutDashboard, label: "Genel bakış" }, { icon: GraduationCap, label: "Eğitimler" }, { icon: QrCode, label: "Yoklama", on: true }, { icon: Wallet, label: "Hakedişim" }]}>
      <div className="grid grid-cols-[auto_1fr] items-start gap-4">
        <div className="s-in rounded-xl border border-border bg-white p-2.5">
          <div className="qr-scan relative grid h-28 w-28 grid-cols-7 gap-[3px]">
            {"1110111100100110111010010011101101101001110110111".split("").map((b, k) => <span key={k} className={b === "1" ? "bg-slate-900" : ""} />)}
          </div>
          <div className="mt-2 text-center font-mono text-[10.5px] text-slate-500">04:52 kaldı</div>
        </div>
        <ul className="space-y-1.5">
          {["Katılımcı 01", "Katılımcı 02", "Katılımcı 03", "Katılımcı 04", "Katılımcı 05"].map((n, k) => (
            <li key={n} className="s-in flex items-center justify-between rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[12px]" style={{ animationDelay: `${200 + k * 160}ms` }}>
              <span>{n}</span><span className="inline-flex items-center gap-1 text-[11px] text-success"><Check className="h-3 w-3" />{k === 3 ? "Geç" : "Geldi"}</span>
            </li>
          ))}
        </ul>
      </div>
    </Frame>
  );
  return (
    <Frame title="Değerlendirme · Neon Kaçış" nav={[{ icon: LayoutDashboard, label: "Genel bakış" }, { icon: Gavel, label: "Jüri", on: true }]}>
      <div className="s-in relative mb-3 grid h-20 place-items-center overflow-hidden rounded-xl bg-[#0b1022]">
        <div className="absolute inset-0 dot-grid opacity-30" />
        <span className="relative inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white"><Gamepad2 className="h-4 w-4" /> Tarayıcıda oyna</span>
      </div>
      <div className="space-y-2">
        {[["Eğlence", 30, 9], ["Temaya uygunluk", 25, 8], ["Yaratıcılık", 25, 9], ["Teknik", 20, 7]].map(([n, w, v], k) => (
          <div key={n as string} className="s-in flex items-center gap-3 text-[12px]" style={{ animationDelay: `${100 + k * 80}ms` }}>
            <span className="w-28 shrink-0">{n} <span className="text-muted">%{w}</span></span>
            <div className="relative h-1.5 flex-1 rounded-full bg-surface-2"><div className="mock-bar absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${(v as number) * 10}%`, animationDelay: `${160 + k * 80}ms` }} /><span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-surface" style={{ left: `${(v as number) * 10}%` }} /></div>
            <span className="w-5 text-right font-mono tabular-nums">{v}</span>
          </div>
        ))}
        <div className="flex justify-end pt-1 text-[12px] text-muted">Ağırlıklı puan <b className="ml-1.5 font-display text-base text-fg">8,4</b></div>
      </div>
    </Frame>
  );
}

function Ring({ v }: { v: number }) {
  const c = 2 * Math.PI * 14;
  return (
    <svg viewBox="0 0 36 36" className="h-9 w-9 -rotate-90"><circle cx="18" cy="18" r="14" fill="none" stroke="rgb(var(--surface-2))" strokeWidth="4" />
      <circle cx="18" cy="18" r="14" fill="none" stroke="rgb(var(--success))" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} className="ring-draw" style={{ ["--c" as string]: c }} /></svg>
  );
}
