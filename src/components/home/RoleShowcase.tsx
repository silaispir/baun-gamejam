"use client";

import { useRef, useState } from "react";
import { Award, CalendarCheck, Check, ClipboardList, Gamepad2, Gavel, GraduationCap, LayoutDashboard, Lock, NotebookPen, Palette, QrCode, Rocket, Users, Wallet } from "lucide-react";
import { RoomArt } from "@/components/scene/pixel";

const ROLES = [
  {
    key: "katilimci", label: "Katılımcı", title: "Başvur, takımını bul, oyununu yayınla",
    points: ["Transkriptle tek adımda başvuru", "QR ile yoklama ve devam durumu", "Görev panosu ve Devlog'lu takım alanı", "Sürümlü oyun teslimi, başarımlar ve belgeler"],
  },
  {
    key: "organizator", label: "Organizatör", title: "Etkinliği uçtan uca tek ekrandan yönet",
    points: ["Etkinlik, tema ve takvim düzenleyici", "Bağımsız puanlama ile şeffaf seçim", "Dengeli (karma) takım oluşturma", "Bütçe, hakediş ve raporlar"],
  },
  {
    key: "egitmen", label: "Eğitmen", title: "Oturumunu aç, QR kodu yansıt, gerisi otomatik",
    points: ["Oturum takvimi ve materyaller", "Süreli QR kodla yoklama", "Saatten otomatik hakediş", "Takımlardan gelen destek talepleri"],
  },
  {
    key: "juri", label: "Jüri", title: "Oyunu tarayıcıda oyna, kriterlerle puanla",
    points: ["Teslim edilen oyunlar korumalı alanda", "Ağırlıklı kriterlerle puan ve yorum", "İlk 3 ödülü puanlardan otomatik atanır", "Sonuç tablosu ve yayın"],
  },
] as const;

/** Rollere göre ekran örnekleri (ARIA sekme deseni: ok tuşlarıyla gezilir). */
export function RoleShowcase() {
  const [i, setI] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const k = (i + d + ROLES.length) % ROLES.length;
    setI(k); tabs.current[k]?.focus();
  };
  const r = ROLES[i]!;
  return (
    <div className="frame">
      <div role="tablist" aria-label="Roller" className="flex overflow-x-auto border-b-4 border-night dark:border-border" onKeyDown={onKey}>
        {ROLES.map((x, k) => (
          <button key={x.key} ref={(b) => { tabs.current[k] = b; }} role="tab" id={`rol-${x.key}`} aria-selected={k === i} aria-controls={`rolp-${x.key}`} tabIndex={k === i ? 0 : -1} onClick={() => setI(k)}
            className={`shrink-0 flex-1 px-2.5 py-4 text-[15px] sm:px-5 sm:text-[16px] font-semibold -outline-offset-4 ${k === i ? "bg-lamp text-night" : "hover:bg-surface-2"}`}>{x.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`rolp-${r.key}`} aria-labelledby={`rol-${r.key}`} className="grid items-stretch lg:grid-cols-[0.8fr_1.2fr] [&>*]:min-w-0">
        <div key={r.key} className="role-copy p-6 sm:p-9">
          <h3 className="font-display text-[36px] leading-[0.95] sm:text-[46px]">{r.title}</h3>
          <ul className="mt-6 space-y-3">
            {r.points.map((p) => <li key={p} className="flex items-start gap-3 text-[16px]"><Check className="mt-1 h-4 w-4 shrink-0 text-success" strokeWidth={3.5} aria-hidden />{p}</li>)}
          </ul>
        </div>
        <div key={`s${r.key}`} className="role-screen border-t-4 border-night bg-bg dark:border-border lg:border-l-4 lg:border-t-0"><Screen role={r.key} /></div>
      </div>
    </div>
  );
}

type Nav = { icon: React.ElementType; label: string; on?: boolean }[];
function Frame({ title, nav, children }: { title: string; nav: Nav; children: React.ReactNode }) {
  return (
    <div className="grid h-full sm:grid-cols-[168px_1fr]" aria-hidden>
      <div className="hidden bg-night p-3 text-[13.5px] text-[#dbe2fa] sm:block">
        <div className="mb-3 truncate px-2 font-display text-[22px] leading-none text-white">Kış Kampı 2026</div>
        {nav.map((n) => <div key={n.label} className={`flex items-center gap-2 px-2 py-1.5 ${n.on ? "bg-lamp font-semibold text-night" : ""}`}><n.icon className="h-4 w-4 shrink-0" /><span className="truncate">{n.label}</span></div>)}
      </div>
      <div className="min-h-[340px] min-w-0 p-5"><div className="mb-4 font-display text-[28px] leading-none">{title}</div>{children}</div>
    </div>
  );
}

function Screen({ role }: { role: (typeof ROLES)[number]["key"] }) {
  const tile = "border-2 border-border bg-surface p-3.5";
  if (role === "katilimci") return (
    <Frame title="Genel bakış" nav={[{ icon: LayoutDashboard, label: "Genel bakış", on: true }, { icon: CalendarCheck, label: "Devam durumu" }, { icon: Users, label: "Takımım" }, { icon: Rocket, label: "Oyun teslimi" }, { icon: Award, label: "Belgelerim" }]}>
      <div className="grid grid-cols-3 gap-3">
        <div className={tile}><div className="text-[13px] text-muted">Devam</div><div className="mt-1 font-display text-[36px] leading-none">%92</div><div className="mt-2 h-2 bg-surface-2"><div className="mock-bar h-full bg-success" style={{ width: "92%" }} /></div></div>
        <div className={tile}><div className="text-[13px] text-muted">Takım</div><div className="mt-1.5 text-[14.5px] font-semibold leading-tight">Piksel Korsanları</div><div className="mt-2 flex gap-1">{["#5b7bd6", "#e2a83c", "#dd6a4e", "#4f9a72"].map((c) => <span key={c} className="h-4 w-4" style={{ background: c }} />)}</div></div>
        <div className={tile}><div className="text-[13px] text-muted">Teslim</div><div className="mt-1 font-display text-[36px] leading-none">v3</div><div className="mt-2 text-[13px] text-success">Jüriye sunuldu</div></div>
      </div>
      <div className={`${tile} mt-3`}>
        <div className="flex items-center justify-between text-[14px] font-semibold"><span>Başarımlar</span><span className="font-normal text-muted">6 / 10</span></div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[Users, Palette, CalendarCheck, NotebookPen, Rocket, Award, null, null, null, null].map((I, k) => (
            <span key={k} className={`badge-pop grid h-9 w-9 place-items-center ${I ? "bg-lamp text-night" : "bg-surface-2 text-muted"}`} style={{ animationDelay: `${200 + k * 60}ms` }}>{I ? <I className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}</span>
          ))}
        </div>
      </div>
    </Frame>
  );
  if (role === "organizator") return (
    <Frame title="Seçim sıralaması" nav={[{ icon: LayoutDashboard, label: "Genel bakış" }, { icon: ClipboardList, label: "Başvurular", on: true }, { icon: Users, label: "Takımlar" }, { icon: Palette, label: "Tema" }, { icon: Wallet, label: "Bütçe" }]}>
      <div className="border-2 border-border bg-surface">
        {([["Aday 01", 91, "Asil"], ["Aday 02", 87, "Asil"], ["Aday 03", 79, "Asil"], ["Aday 04", 64, "Yedek"], ["Aday 05", 58, "Yedek"]] as const).map(([n, v, st], k) => (
          <div key={n} className="flex items-center gap-3 border-b-2 border-border px-3.5 py-2.5 text-[14px] last:border-0">
            <span className="w-16 shrink-0 font-medium">{n}</span>
            <div className="h-2.5 flex-1 bg-surface-2"><div className={`mock-bar h-full ${st === "Asil" ? "bg-success" : "bg-warning"}`} style={{ width: `${v}%`, animationDelay: `${120 + k * 70}ms` }} /></div>
            <span className="w-6 text-right tabular-nums">{v}</span>
            <span className={`w-12 text-right font-semibold ${st === "Asil" ? "text-success" : "text-warning"}`}>{st}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
  if (role === "egitmen") return (
    <Frame title="Unity ile 2D platform" nav={[{ icon: LayoutDashboard, label: "Genel bakış" }, { icon: GraduationCap, label: "Eğitimler" }, { icon: QrCode, label: "Yoklama", on: true }, { icon: Wallet, label: "Hakedişim" }]}>
      <div className="grid grid-cols-[auto_1fr] items-start gap-4">
        <div className="border-2 border-border bg-white p-3">
          <div className="qr-scan relative grid h-32 w-32 grid-cols-7">
            {"1110111100100110111010010011101101101001110110111".split("").map((b, k) => <span key={k} className={b === "1" ? "bg-[#1d2347]" : ""} />)}
          </div>
          <div className="mt-2.5 text-center text-[14px] font-semibold tabular-nums text-[#1d2347]">04:52 kaldı</div>
        </div>
        <ul className="space-y-2">
          {["Katılımcı 01", "Katılımcı 02", "Katılımcı 03", "Katılımcı 04", "Katılımcı 05"].map((n, k) => (
            <li key={n} className="badge-pop flex items-center justify-between border-2 border-border bg-surface px-3 py-1.5 text-[14px]" style={{ animationDelay: `${200 + k * 260}ms` }}>
              <span>{n}</span><span className={k === 3 ? "text-warning" : "text-success"}>{k === 3 ? "Geç" : "Geldi"}</span>
            </li>
          ))}
        </ul>
      </div>
    </Frame>
  );
  return (
    <Frame title="Neon Kaçış" nav={[{ icon: LayoutDashboard, label: "Genel bakış" }, { icon: Gavel, label: "Jüri", on: true }]}>
      <div className="relative mb-4 h-24 overflow-hidden border-2 border-border"><RoomArt name="salon" className="h-full w-full" /><span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 bg-lamp px-2.5 py-1 text-[14px] font-semibold text-night"><Gamepad2 className="h-4 w-4" /> Oyna</span></div>
      <div className="space-y-3">
        {([["Eğlence", 30, 9], ["Temaya uygunluk", 25, 8], ["Yaratıcılık", 25, 9], ["Teknik", 20, 7]] as const).map(([n, w, v], k) => (
          <div key={n} className="flex items-center gap-3 text-[14px]">
            <span className="w-36 shrink-0">{n} <span className="text-muted">%{w}</span></span>
            <div className="flex h-3 flex-1 gap-[3px]">{Array.from({ length: 10 }, (_, q) => <span key={q} className={`badge-pop flex-1 ${q < v ? "bg-brand" : "bg-border"}`} style={{ animationDelay: `${k * 90 + q * 35}ms` }} />)}</div>
            <span className="w-5 text-right font-semibold tabular-nums">{v}</span>
          </div>
        ))}
        <div className="flex items-baseline justify-end gap-2 pt-1 text-[14px] text-muted">Ağırlıklı puan <b className="font-display text-[34px] font-normal leading-none text-fg">8,4</b></div>
      </div>
    </Frame>
  );
}
