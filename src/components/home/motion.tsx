"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** Kullanıcının "hareketi azalt" tercihi (SSR'da false). */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

type RevealProps = {
  children: ReactNode; className?: string; delay?: number;
  variant?: "up" | "blur" | "scale" | "left" | "right";
  as?: "div" | "section" | "li" | "article" | "span";
  id?: string;
  labelledBy?: string;
};

/**
 * Görünür alana girince bir kez canlanır. İçerik JS olmadan da görünür kalır:
 * gizleme yalnızca <html class="js"> varken uygulanır (bkz. globals.css [data-reveal]).
 */
export function Reveal({ children, className, delay = 0, variant = "up", as = "div", id, labelledBy }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const Tag = as as "div";
  return (
    <Tag ref={ref as React.RefObject<HTMLDivElement>} id={id} aria-labelledby={labelledBy} data-reveal={variant} data-shown={shown ? "" : undefined}
      style={{ "--d": `${delay}ms` } as CSSProperties} className={className}>
      {children}
    </Tag>
  );
}

/** Görünür olunca 0'dan hedefe sayar. SSR çıktısı gerçek sayıdır (JS kapalıyken doğru görünür). */
export function CountUp({ value, pad = 0, duration = 1600, className }: { value: number; pad?: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => {
        const k = Math.min(1, (t - t0) / duration);
        setN(Math.round(value * (1 - Math.pow(1 - k, 4))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    setN(0);
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, duration]);
  return <span ref={ref} className={className} aria-label={String(value)}><span aria-hidden>{String(n).padStart(pad, "0")}</span></span>;
}

/** 3B eğilme + parlama: imleci izler. Dokunmatik ve hareketi azalt tercihinde devre dışı. */
export function Tilt({ children, className, max = 7 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--rx", `${(0.5 - y) * max}deg`);
        el.style.setProperty("--ry", `${(x - 0.5) * max}deg`);
        el.style.setProperty("--gx", `${x * 100}%`);
        el.style.setProperty("--gy", `${y * 100}%`);
        el.dataset.tilting = "";
      });
    };
    const leave = () => { cancelAnimationFrame(raf); el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); delete el.dataset.tilting; };
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); cancelAnimationFrame(raf); };
  }, [max]);
  return <div ref={ref} className={`tilt ${className ?? ""}`}><div className="tilt-inner">{children}<span className="tilt-glare" aria-hidden /></div></div>;
}

/** Kart ızgarası için imleci izleyen ışık: kartın kenarı ve yüzeyi imlecin olduğu yerde aydınlanır. */
export function Spotlight({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover)").matches) return;
    const move = (e: PointerEvent) => {
      for (const c of el.querySelectorAll<HTMLElement>(".spot")) {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--mx", `${e.clientX - r.left}px`);
        c.style.setProperty("--my", `${e.clientY - r.top}px`);
      }
    };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  }, []);
  return <div ref={ref} className={className}>{children}</div>;
}

/** İmleci hafifçe takip eden "mıknatıs" sarmalayıcı (birincil çağrı düğmeleri için). */
export function Magnetic({ children, className, strength = 0.25 }: { children: ReactNode; className?: string; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * strength}px, ${(e.clientY - r.top - r.height / 2) * strength}px)`;
    };
    const leave = () => { el.style.transform = ""; };
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [strength]);
  return <span ref={ref} className={`magnetic inline-flex ${className ?? ""}`}>{children}</span>;
}

/** Sayfanın üstünde okuma ilerlemesi çubuğu + kaydırınca başlığın gölgelenmesi (html[data-scrolled]). */
export function ScrollFx() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const root = document.documentElement;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = root.scrollHeight - innerHeight;
        const p = max > 0 ? scrollY / max : 0;
        if (bar.current) bar.current.style.transform = `scaleX(${p})`;
        if (scrollY > 8) root.dataset.scrolled = ""; else delete root.dataset.scrolled;
      });
    };
    on();
    addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); delete root.dataset.scrolled; };
  }, []);
  return <div ref={bar} className="scroll-progress" aria-hidden />;
}
