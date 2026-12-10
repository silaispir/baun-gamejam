"use client";

/*
 * "Eskiz defteri" ana sayfa sahnesi — GSAP + ScrollTrigger.
 * Kural: içerik JS olmadan ve "hareketi azalt" tercihinde tamamen görünür kalır;
 * gizleme yalnızca html.js + prefers-reduced-motion: no-preference altında CSS ile yapılır.
 */
import { Fragment, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Box, Gamepad2, Gavel, PenTool, Users } from "lucide-react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const MOTION_OK = "(prefers-reduced-motion: no-preference)";

/** "Fikirden [[48 saatte]]" → kelimeler ve mercan vurgu etiketleri. */
function tokens(text: string) {
  return text.split(/(\[\[.+?\]\])/).filter(Boolean).flatMap((part) =>
    part.startsWith("[[") ? [{ mark: true, t: part.slice(2, -2) }] : part.split(/\s+/).filter(Boolean).map((t) => ({ mark: false, t })),
  );
}

/** Noktalı durum etiketi ("şu an bu aşamada", küp çevresindeki aşama notları). */
export function Tag({ children, tone = "paper", className = "" }: { children: ReactNode; tone?: "paper" | "coral" | "hot" | "amber"; className?: string }) {
  return <span className={`tag tag-${tone} ${className}`}><span className="tag-dot" aria-hidden />{children}</span>;
}

/**
 * Kelime kelime aşağıdan yükselen başlık. `[[...]]` mercan fosforlu kalemle vurgulanır.
 * `now` verilirse sayfa açılır açılmaz oynar (kahraman), yoksa görünür alana girince.
 */
export function WordsIn({ text, as = "h2", className = "", now = false, delay = 0, id }: { text: string; as?: "h1" | "h2" | "p"; className?: string; now?: boolean; delay?: number; id?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const Tag = as;
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const el = ref.current!;
      const tl = gsap.timeline({ delay, scrollTrigger: now ? undefined : { trigger: el, start: "top 88%", once: true } });
      tl.fromTo(el.querySelectorAll(".wi-in"), { y: 0, yPercent: 115, rotate: 5 }, { y: 0, yPercent: 0, rotate: 0, duration: 1, ease: "expo.out", stagger: 0.055 });
      const bgs = el.querySelectorAll(".mark-bg");
      if (bgs.length) tl.fromTo(bgs, { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: "expo.out" }, "-=0.55");
    });
    return () => mm.revert();
  }, { scope: ref });
  const list = tokens(text);
  return (
    <Tag ref={ref} id={id} className={`words-in ${className}`}>
      {list.map((w, i) => (
        <Fragment key={i}>
          <span className="wi"><span className={w.mark ? "wi-in mark" : "wi-in"}>{w.mark ? <><span className="mark-bg" aria-hidden />{w.t}</> : w.t}</span></span>
          {i < list.length - 1 && !/^[.,;:!?]/.test(list[i + 1].t) ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}

/** Kaydırdıkça kelimeleri soluktan mürekkebe dolduran manifesto metni. */
export function ScrubText({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      gsap.fromTo(ref.current!.querySelectorAll(".sw"), { opacity: 0.18 }, {
        opacity: 1, ease: "none", stagger: 0.08,
        scrollTrigger: { trigger: ref.current, start: "top 78%", end: "bottom 42%", scrub: 0.6 },
      });
    });
    return () => mm.revert();
  }, { scope: ref });
  const list = tokens(text);
  return (
    <p ref={ref} className={className}>
      {list.map((w, i) => (
        <Fragment key={i}>
          {w.mark ? <span className="sw mark"><span className="mark-bg" aria-hidden />{w.t}</span> : <span className="sw">{w.t}</span>}
          {i < list.length - 1 && !/^[.,;:!?]/.test(list[i + 1].t) ? " " : null}
        </Fragment>
      ))}
    </p>
  );
}

const FACES = [
  { k: "front", icon: null, label: "saat", tone: "coral" },
  { k: "right", icon: PenTool, label: "Eskiz", tone: "paper" },
  { k: "back", icon: Box, label: "Prototip", tone: "paper" },
  { k: "left", icon: Gamepad2, label: "Oyun", tone: "ink" },
  { k: "top", icon: Users, label: "Takım", tone: "paper" },
  { k: "bottom", icon: Gavel, label: "Jüri", tone: "coral" },
] as const;

/**
 * Jam küpü: gerçek CSS 3B (preserve-3d) küp. Kendi ekseninde yavaşça döner,
 * kaydırdıkça devrilir, imlece doğru hafifçe eğilir. Yüzleri jam'in aşamaları.
 */
export function JamCube({ className = "", scroll = true }: { className?: string; scroll?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const root = ref.current!;
      gsap.to(root.querySelector(".cube-spin"), { rotationY: "+=360", duration: 26, ease: "none", repeat: -1 });
      if (scroll) gsap.fromTo(root.querySelector(".cube-scroll"), { rotationX: -18, rotationZ: 0 }, {
        rotationX: 200, rotationZ: 24, ease: "none",
        scrollTrigger: { trigger: root, start: "top 35%", end: "bottom -60%", scrub: 1 },
      });
      gsap.fromTo(root.querySelector(".cube-pop"), { scale: 0.4, autoAlpha: 0, y: 40 }, { scale: 1, autoAlpha: 1, y: 0, duration: 1.4, ease: "elastic.out(1, 0.6)", delay: 0.45 });
      const tilt = root.querySelector(".cube-tilt");
      const rx = gsap.quickTo(tilt, "rotationX", { duration: 0.8, ease: "power3.out" });
      const ry = gsap.quickTo(tilt, "rotationY", { duration: 0.8, ease: "power3.out" });
      const move = (e: PointerEvent) => {
        rx(((e.clientY / window.innerHeight) - 0.5) * -22);
        ry(((e.clientX / window.innerWidth) - 0.5) * 30);
      };
      window.addEventListener("pointermove", move, { passive: true });
      return () => window.removeEventListener("pointermove", move);
    });
    return () => mm.revert();
  }, { scope: ref });
  return (
    <div ref={ref} className={`cube-scene ${className}`} aria-hidden>
      <div className="cube-pop">
        <div className="cube-tilt">
          <div className="cube-scroll">
            <div className="cube-spin">
              {FACES.map(({ k, icon: Icon, label, tone }) => (
                <div key={k} className={`cube-face f-${k} t-${tone}`}>
                  {Icon ? <Icon strokeWidth={2.2} /> : <span className="cube-big font-display font-bold leading-none tracking-tight">48</span>}
                  <span className="cube-label font-mono font-semibold uppercase tracking-[0.14em]">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="cube-shadow" />
    </div>
  );
}

export type Stage = { title: string; text: string; points: string[]; when?: string };

/**
 * Süreç şeridi: geniş ekranda bölüm sabitlenir ve beş durak yatay olarak kayar,
 * üstteki ilerleme çizgisi dolar. Dar ekranda ve hareketi azalt tercihinde dikey liste.
 */
export function StageTrack({ stages, current, eventName }: { stages: Stage[]; current: number; eventName?: string }) {
  const ref = useRef<HTMLElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(`(min-width: 1024px) and ${MOTION_OK}`, () => {
      const root = ref.current!;
      const track = root.querySelector<HTMLElement>(".track")!;
      root.classList.add("is-pinned");
      const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 64);
      const tl = gsap.timeline({
        scrollTrigger: { trigger: root, start: "top top", end: () => `+=${dist() + window.innerHeight * 0.35}`, pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1 },
      });
      tl.to(track, { x: () => -dist(), ease: "none" }, 0)
        .fromTo(root.querySelector(".track-fill"), { scaleX: 0 }, { scaleX: 1, ease: "none" }, 0);
      root.querySelectorAll<HTMLElement>(".stage-card").forEach((card) => {
        gsap.fromTo(card.querySelector(".stage-num"), { yPercent: 40, opacity: 0.25 }, {
          yPercent: 0, opacity: 1, ease: "none",
          scrollTrigger: { trigger: card, containerAnimation: tl, start: "left 85%", end: "left 45%", scrub: true },
        });
      });
      return () => root.classList.remove("is-pinned");
    });
    return () => mm.revert();
  }, { scope: ref });

  return (
    <section ref={ref} id="surec" className="stage-track relative scroll-mt-20 overflow-hidden" aria-labelledby="surec-baslik">
      <div className="track-head mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-6 px-4 pt-24 sm:px-6">
        <WordsIn id="surec-baslik" text="Başvurudan belgeye, [[beş durak]]." className="max-w-3xl font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[48px]" />
        <p className="max-w-sm text-[15px] leading-relaxed text-muted">
          {eventName ? <>Tarihler <span className="font-medium text-fg">{eventName}</span> takviminden geliyor.</> : "Her etkinlik aynı beş aşamadan geçer."} Kaydırdıkça ilerle.
        </p>
      </div>
      <div className="mx-auto mt-10 max-w-7xl px-4 sm:px-6" aria-hidden>
        <div className="track-line h-[3px] overflow-hidden rounded-full bg-fg/10"><div className="track-fill h-full origin-left rounded-full bg-[rgb(var(--coral))]" style={{ transform: `scaleX(${current < 0 ? 0 : Math.min(1, (current + 0.5) / stages.length)})` }} /></div>
      </div>
      <ol className="track mt-8 grid gap-5 px-4 pb-24 sm:px-6">
        {stages.map((s, i) => {
          const state = current < 0 ? "next" : i < current ? "done" : i === current ? "now" : "next";
          return (
            <li key={s.title} className={`stage-card paper-card relative flex flex-col p-7 ${state === "now" ? "is-now" : ""}`}>
              <div className="flex items-start justify-between gap-4">
                <span className="stage-num font-display text-[72px] font-bold leading-[0.8] tracking-tight tabular-nums">{i + 1}</span>
                <div className="flex flex-col items-end gap-2 text-right">
                  {state === "now" && <Tag tone="coral">şu an bu aşamada</Tag>}
                  {state === "done" && <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">tamamlandı</span>}
                  {s.when && <span className="font-mono text-[12px] tabular-nums text-muted">{s.when}</span>}
                </div>
              </div>
              <h3 className="mt-7 font-display text-[26px] font-semibold leading-tight tracking-tight">{s.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{s.text}</p>
              <ul className="mt-6 space-y-2.5 border-t border-fg/10 pt-5 text-[14px]">
                {s.points.map((p) => <li key={p} className="flex gap-2.5"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[rgb(var(--coral))]" aria-hidden />{p}</li>)}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
