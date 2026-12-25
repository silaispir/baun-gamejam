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

/** Sayfa kaydırıldığını html[data-scrolled] ile bildirir: üst menü sahnenin üstünden zemine oturur. */
export function ScrollFx() {
  useEffect(() => {
    const root = document.documentElement;
    const on = () => { if (scrollY > 8) root.dataset.scrolled = ""; else delete root.dataset.scrolled; };
    on();
    addEventListener("scroll", on, { passive: true });
    return () => { removeEventListener("scroll", on); delete root.dataset.scrolled; };
  }, []);
  return null;
}
