import Link from "next/link";
import { ArrowRight, Check, Code2, FileText, Gamepad2, Music2, Palette, PenTool, Play, QrCode, ScrollText, ShieldCheck, Users, Gavel } from "lucide-react";
import { Reveal, Spotlight } from "./motion";

/** Bölüm başlığı: göz atma etiketi + başlık + açıklama, kaydırınca belirir. */
export function SectionHead({ eyebrow, title, text, action, center }: { eyebrow: string; title: React.ReactNode; text?: string; action?: React.ReactNode; center?: boolean }) {
  return (
    <div className={`mb-12 flex flex-wrap items-end gap-4 ${center ? "flex-col items-center text-center" : "justify-between"}`}>
      <Reveal className={center ? "max-w-2xl" : "max-w-2xl"}>
        <div className={`eyebrow flex items-center gap-2 ${center ? "justify-center" : ""}`}><span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />{eyebrow}</div>
        <h2 className="mt-3 text-3xl font-semibold sm:text-[44px] sm:leading-[1.06]">{title}</h2>
        {text && <p className="mt-4 text-[16px] leading-relaxed text-muted">{text}</p>}
      </Reveal>
      {action && <Reveal delay={120}>{action}</Reveal>}
    </div>
  );
}

/** Sonsuz kayan anahtar kelime şeridi. Üstüne gelince durur; hareketi azalt tercihinde sabit. */
export function Marquee({ words }: { words: string[] }) {
  const row = (hidden: boolean) => (
    <div className="marquee-row flex shrink-0 items-center gap-10 pr-10" aria-hidden={hidden || undefined}>
      {words.map((w, i) => (
        <span key={`${w}${i}`} className="flex items-center gap-10">
          <span className={`whitespace-nowrap font-display text-[44px] font-semibold tracking-tight sm:text-[64px] ${i % 2 ? "marquee-outline" : ""}`}>{w}</span>
          <span className="marquee-sep" aria-hidden />
        </span>
      ))}
    </div>
  );
  return (
    <div className="marquee relative flex overflow-hidden border-y border-border py-7 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
      {row(false)}{row(true)}
    </div>
  );
}

/** Özellik vitrini: her kutu kendi küçük canlandırmasıyla, imleci izleyen ışıkla. */
export function FeatureBento() {
  const tile = "spot card relative overflow-hidden p-6";
  return (
    <Spotlight className="grid gap-4 lg:grid-cols-6">
      <Reveal className={`${tile} lg:col-span-4`}>
        <FeatTitle icon={FileText} title="e-Devlet transkripti saniyeler içinde okunur" text="Başvuruda yüklenen PDF'ten sınıf, GNO ve programlama dersleri otomatik çıkarılır; seçim puanına doğrudan yansır." />
        <div className="mt-6 grid gap-4 sm:grid-cols-[180px_1fr]">
          <div className="doc relative h-[150px] overflow-hidden rounded-lg border border-border bg-bg p-3" aria-hidden>
            <div className="mb-2 h-2 w-16 rounded bg-fg/20" />
            {Array.from({ length: 9 }).map((_, i) => <div key={i} className="mb-1.5 h-1.5 rounded bg-fg/10" style={{ width: `${55 + ((i * 37) % 40)}%` }} />)}
            <div className="doc-scan absolute inset-x-0 h-8" />
          </div>
          <dl className="grid grid-cols-2 gap-2 self-center">
            {[["Sınıf", "3"], ["GNO", "3,21 / 4"], ["Programlama dersi", "4 ders"], ["Kaynak", "e-Devlet PDF"]].map(([k, v], i) => (
              <div key={k} className="field-pop rounded-lg border border-border bg-bg/60 px-3 py-2" style={{ animationDelay: `${i * 0.35}s` }}>
                <dt className="text-[11px] text-muted">{k}</dt><dd className="mt-0.5 flex items-center gap-1.5 text-[14px] font-semibold">{v}<Check className="h-3.5 w-3.5 text-success" aria-hidden /></dd>
              </div>
            ))}
          </dl>
        </div>
      </Reveal>

      <Reveal delay={80} className={`${tile} lg:col-span-2`}>
        <FeatTitle icon={QrCode} title="Süreli QR ile yoklama" text="Kod belirlenen süre sonunda geçersiz olur; devam oranı anında hesaplanır." />
        <div className="mt-6 flex justify-center" aria-hidden>
          <div className="relative rounded-xl border border-border bg-white p-3">
            <div className="qr-scan relative grid h-28 w-28 grid-cols-7 gap-[3px]">
              {"1110111100100110111010010011101101101001110110111".split("").map((b, k) => <span key={k} className={b === "1" ? "bg-slate-900" : ""} />)}
            </div>
            <span className="qr-ok absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-success text-white shadow-lg"><Check className="h-4 w-4" /></span>
          </div>
        </div>
      </Reveal>

      <Reveal className={`${tile} lg:col-span-2`}>
        <FeatTitle icon={Gamepad2} title="Oyunlar tarayıcıda oynanır" text="WebGL / HTML5 teslimler korumalı alanda (sandbox + CSP) çalışır; kurulum gerekmez." />
        <div className="relative mt-6 h-[118px] overflow-hidden rounded-xl border border-border bg-[#120f2a]" aria-hidden>
          <div className="absolute inset-0 bg-gradient-to-b from-[#1b1645] via-[#3b2a6b] to-[#e07a52]" />
          <div className="absolute bottom-[26px] left-[58%] h-9 w-9 rounded-full bg-[#ffc98a] opacity-90" />
          <svg viewBox="0 0 240 118" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><path d="M0 92 Q 60 70 120 86 T 240 82 V118 H0 Z" fill="#2c2152" /><rect y="100" width="240" height="18" fill="#1b1638" /></svg>
          <div className="play-hero absolute bottom-[18px] left-0 w-full"><svg viewBox="-12 -30 24 32" className="h-8 w-6"><path d="M-9 0 Q -9 -20 0 -27 Q 9 -20 9 0 Z" fill="#e8e6f5" /><path d="M-4 -24 Q 0 -29 4 -24 L3 -18 Q 0 -16 -3 -18 Z" fill="#1b1638" /><circle cx="9" cy="-12" r="3" fill="#fde68a" /></svg></div>
          <div className="absolute inset-x-0 top-0 flex items-center gap-2 bg-black/30 px-2.5 py-1.5 text-[10.5px] text-white/85 backdrop-blur">
            <Play className="h-3 w-3" /><span className="font-medium">Oyna</span>
            <span className="ml-auto h-1 w-16 overflow-hidden rounded-full bg-white/15"><span className="play-load block h-full bg-emerald-400" /></span>
            <span className="font-mono">WebGL</span>
          </div>
        </div>
      </Reveal>

      <Reveal delay={80} className={`${tile} lg:col-span-2`}>
        <FeatTitle icon={Gavel} title="Ağırlıklı jüri puanı" text="Kriterler ve ağırlıklar etkinliğe göre ayarlanır; sıralama otomatik çıkar." />
        <div className="mt-6 space-y-2.5" aria-hidden>
          {[["Eğlence", 90, "%30"], ["Tema", 80, "%25"], ["Yaratıcılık", 86, "%25"], ["Teknik", 70, "%20"]].map(([n, v, w], i) => (
            <div key={n as string} className="flex items-center gap-3 text-[12px]">
              <span className="w-20 shrink-0 text-muted">{n}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"><div className="bar-loop h-full rounded-full bg-accent" style={{ width: `${v}%`, animationDelay: `${i * 0.15}s` }} /></div>
              <span className="w-8 text-right font-mono text-muted">{w}</span>
            </div>
          ))}
        </div>
      </Reveal>

      <Reveal delay={160} className={`${tile} lg:col-span-2`}>
        <FeatTitle icon={ScrollText} title="QR ile doğrulanan belgeler" text="Katılım ve başarı belgeleri benzersiz kodla üretilir; herkes doğrulayabilir." />
        <div className="relative mt-6 rounded-xl border border-border bg-bg p-4" aria-hidden>
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Katılım belgesi</div>
          <div className="mt-1.5 h-2.5 w-32 rounded bg-fg/15" /><div className="mt-1.5 h-2 w-24 rounded bg-fg/10" />
          <div className="mt-3 font-mono text-[11px] text-muted">GJ-27-4F2K-9QX</div>
          <span className="stamp absolute right-4 top-1/2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full border-2 border-success text-center text-[10px] font-bold uppercase leading-tight tracking-wide text-success">Geçerli</span>
        </div>
      </Reveal>

      <Reveal className={`${tile} lg:col-span-3`}>
        <FeatTitle icon={Users} title="Dengeli takımlar, tek tıkla" text="Programcı ve tasarımcı dağılımı gözetilerek karma takımlar kurulur; takımlar arası fark en fazla 1 kişi." />
        <div className="team-demo relative mt-6 h-[110px]" aria-hidden>
          {Array.from({ length: 12 }).map((_, i) => <span key={i} className={`team-dot t${i} ${i % 3 === 0 ? "bg-accent" : "bg-brand"}`} />)}
          {[0, 1, 2].map((k) => <span key={`g${k}`} className={`team-ring g${k}`} />)}
        </div>
      </Reveal>

      <Reveal delay={80} className={`${tile} lg:col-span-3`}>
        <FeatTitle icon={Palette} title="Her etkinliğe kendi teması" text="Renkler, kapak ve içerik bölümleri tema düzenleyiciyle ayarlanır; açık ve koyu modda okunaklı kalır." />
        <div className="theme-demo mt-6 flex items-center gap-4" aria-hidden>
          <div className="theme-banner relative h-[100px] flex-1 overflow-hidden rounded-xl p-4 text-white">
            <div className="font-display text-lg font-semibold">Bahar Game Jam</div><div className="mt-1 text-xs opacity-80">Tema: “Zaman döngüsü”</div>
            <span className="theme-chip absolute bottom-3 right-3 rounded-md px-2 py-0.5 text-[11px] font-medium">Başvur →</span>
          </div>
          <div className="flex flex-col gap-2">{[0, 1, 2].map((k) => <span key={k} className={`theme-sw sw${k} h-7 w-7 rounded-lg`} />)}</div>
        </div>
      </Reveal>
    </Spotlight>
  );
}

function FeatTitle({ icon: Icon, title, text }: { icon: React.ElementType; title: string; text: string }) {
  return (
    <div className="relative">
      <span className="icon-chip h-9 w-9"><Icon className="h-4 w-4" aria-hidden /></span>
      <h3 className="mt-4 text-[19px] font-semibold leading-snug">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
    </div>
  );
}

/** Kapanış çağrısı: koyu panel, ızgara ve süzülen takım rolleri. */
export function FinalCta({ applyHref, applyOpen }: { applyHref: string; applyOpen: boolean }) {
  const roles = [
    { icon: Code2, label: "Programcı", pos: "left-[7%] top-[18%]", r: "-4deg", d: "0s", c: "#38bdf8" },
    { icon: PenTool, label: "Tasarımcı", pos: "right-[8%] top-[22%]", r: "5deg", d: "-1.5s", c: "#f59e0b" },
    { icon: Palette, label: "Sanatçı", pos: "left-[11%] bottom-[16%]", r: "4deg", d: "-3s", c: "#c084fc" },
    { icon: Music2, label: "Ses", pos: "right-[12%] bottom-[18%]", r: "-5deg", d: "-4.5s", c: "#34d399" },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 pt-28 sm:px-6">
      <Reveal variant="scale" className="cta-panel relative overflow-hidden rounded-[28px] bg-[#0b1022] px-6 py-16 text-center text-white sm:px-12 sm:py-24">
        <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(rgb(255_255_255/0.06)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.06)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_70%)]" aria-hidden />
        <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[rgb(var(--brand))] opacity-40 blur-[90px]" aria-hidden />
        <div className="absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-[rgb(var(--accent))] opacity-30 blur-[90px]" aria-hidden />
        {roles.map(({ icon: Icon, label, pos, r, d, c }) => (
          <span key={label} className={`cta-role absolute hidden items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-[13px] font-medium text-white/85 shadow-xl backdrop-blur lg:inline-flex ${pos}`} style={{ ["--r" as string]: r, animationDelay: d, transform: `rotate(${r})` }} aria-hidden>
            <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: c }}><Icon className="h-3.5 w-3.5 text-[#0b1022]" /></span>{label}
          </span>
        ))}
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[13px] text-white/80"><span className="live-dot" aria-hidden />Sıradaki jam seni bekliyor</span>
          <h2 className="mx-auto mt-6 max-w-3xl font-display text-[40px] font-semibold leading-[1.02] tracking-tight sm:text-[64px]">Bir sonraki oyun<br />senin takımından çıksın.</h2>
          <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-white/70">Eğitim kampında öğren, 48 saatte üret, jüriye sun. Belgen QR koduyla her yerde doğrulanır.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href={applyHref} className="btn bg-white px-6 py-3 text-[15px] text-[#0b1022] hover:bg-white/90">{applyOpen ? "Hemen başvur" : "Etkinlikleri gör"} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            <Link href="/dogrula" className="btn border border-white/20 px-6 py-3 text-[15px] text-white hover:bg-white/10"><ShieldCheck className="h-4 w-4" aria-hidden /> Belge doğrula</Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
