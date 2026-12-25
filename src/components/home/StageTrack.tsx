"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Sprite, type SpriteName } from "@/components/scene/pixel";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export type Stage = { title: string; text: string; points: string[]; when?: string };
const ART: SpriteName[] = ["mail", "list", "board", "arcade", "cup"];

/**
 * Süreç yolu: geniş ekranda bölüm sabitlenir, kaydırdıkça öğrenci beş durak boyunca yürür.
 * Dar ekranda ve hareketi azalt tercihinde alt alta liste.
 */
export function StageTrack({ stages, current, eventName }: { stages: Stage[]; current: number; eventName?: string }) {
  const ref = useRef<HTMLElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
      const root = ref.current!, track = root.querySelector<HTMLElement>(".track")!, ground = root.querySelector<HTMLElement>(".track-ground")!, walker = root.querySelector<HTMLElement>(".walker")!;
      root.classList.add("is-pinned");
      const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 64);
      let stop = 0;
      const pos = { p: 0 };
      gsap.to(pos, {
        p: 1, ease: "none",
        scrollTrigger: {
          trigger: root, start: "top top", end: () => `+=${dist() + window.innerHeight * 0.35}`, pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1,
          onUpdate: (st) => { walker.dataset.dir = st.direction < 0 ? "left" : "right"; },
        },
        onUpdate: () => {
          const p = pos.p, x = p * dist();
          track.style.transform = `translateX(${-x}px)`;
          ground.style.backgroundPositionX = `${-x}px`;
          walker.style.transform = `translateX(${p * (window.innerWidth * 0.78)}px)`;
          walker.dataset.step = String(Math.floor((x + p * window.innerWidth * 0.78) / 26) % 2);
          clearTimeout(stop); stop = window.setTimeout(() => { walker.dataset.step = "1"; }, 160);
        },
      });
      return () => { clearTimeout(stop); root.classList.remove("is-pinned"); walker.style.transform = ""; track.style.transform = ""; ground.style.backgroundPositionX = ""; };
    });
    return () => mm.revert();
  }, { scope: ref });

  return (
    <section ref={ref} id="surec" className="stage-track relative scroll-mt-16 overflow-hidden" aria-labelledby="surec-baslik">
      <div className="track-head mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-10 gap-y-4 px-4 pt-24 sm:px-6">
        <h2 id="surec-baslik" className="font-display text-[44px] leading-[0.95] sm:text-[64px]">Başvurudan belgeye beş durak</h2>
        <p className="max-w-sm text-[16px] leading-relaxed text-muted">{eventName ? <>Tarihler <span className="font-medium text-fg">{eventName}</span> takviminden geliyor.</> : "Her etkinlik aynı beş aşamadan geçer."}</p>
      </div>
      <ol className="track mt-10 grid gap-5 px-4 pb-16 sm:px-6">
        {stages.map((s, i) => {
          const state = current < 0 ? "next" : i < current ? "done" : i === current ? "now" : "next";
          return (
            <li key={s.title} className={`stage-card relative flex flex-col ${state === "now" ? "is-now" : ""}`}>
              <div className="flex items-end justify-between gap-4">
                <Sprite name={ART[i % ART.length]!} className="h-20 w-20" />
                <p className="text-right text-[14px] leading-snug text-muted">
                  {state === "now" && <strong className="block font-semibold text-fg">şu an bu aşamada</strong>}
                  {state === "done" && <span className="block">tamamlandı</span>}
                  {s.when && <span className="block tabular-nums">{s.when}</span>}
                </p>
              </div>
              <h3 className="mt-5 font-display text-[34px] leading-none">{s.title}</h3>
              <p className="mt-3 text-[15.5px] leading-relaxed text-muted">{s.text}</p>
              <ul className="mt-5 space-y-2 border-t-2 border-border pt-4 text-[15px]">
                {s.points.map((p) => <li key={p} className="flex gap-3"><span className="mt-[8px] h-1.5 w-1.5 shrink-0 bg-fg" aria-hidden />{p}</li>)}
              </ul>
            </li>
          );
        })}
      </ol>
      <div className="track-ground" aria-hidden>
        <div className="walker" data-step="1" data-dir="right"><Sprite name="walkA" className="walk-a" /><Sprite name="walkB" className="walk-b" /></div>
      </div>
    </section>
  );
}
