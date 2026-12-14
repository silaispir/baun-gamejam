"use client";

/*
 * Jam dünyası: ana sayfa kahramanındaki etkileşimli voksel ada (three.js, tek çizim çağrısı).
 * Kâğıttaki noktalardan kurulur; Eskiz → Prototip → Oyun aşamaları dalga hâlinde boyanır.
 * Sürükleyerek çevrilir, imlece doğru eğilir, kaydırdıkça dağılır.
 * three.js yalnızca burada, dinamik olarak yüklenir. WebGL yoksa CSS küpe düşer;
 * "hareketi azalt" tercihinde bitmiş dünya tek kare olarak çizilir.
 */
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { RotateCcw } from "lucide-react";
import { JamCube } from "./sketch";
import { buildWorld } from "./jam-world-data";

const STAGES = [
  { label: "Eskiz", note: "Fikir kâğıtta: çizgiler ve kutular." },
  { label: "Prototip", note: "Gri kutular oynanır hâle gelir." },
  { label: "Oyun", note: "Renk, ışık ve cila: oyun yayında." },
] as const;

const VERT = /* glsl */ `
attribute vec3 aPos; attribute vec3 aSize; attribute vec3 aColor; attribute vec4 aMeta;
uniform float uTime, uBuild, uStage, uExplode, uDim;
uniform vec3 uPaper, uGreyLo, uGreyHi;
varying vec3 vCol; varying vec3 vN; varying vec2 vUv; varying vec2 vFs; varying float vSketch; varying float vGlow;
float backOut(float t) { float u = t - 1.0; return 1.0 + 2.70158 * u * u * u + 1.70158 * u * u; }
void main() {
  float kind = aMeta.z; float rnd = aMeta.w;
  float b = clamp(uBuild * 1.6 - aMeta.x * 0.6, 0.0, 1.0);
  float e = backOut(b);
  float k1 = smoothstep(0.0, 1.0, clamp(uStage * 1.7 - aMeta.y * 0.7, 0.0, 1.0));
  float k2 = smoothstep(0.0, 1.0, clamp((uStage - 1.0) * 1.7 - aMeta.y * 0.7, 0.0, 1.0));
  float pop = sin(3.14159 * k1) + sin(3.14159 * k2);
  float life = k2;
  vec3 size = aSize * clamp(e, 0.0, 1.2) * (1.0 + pop * 0.2);
  vec3 p = aPos;
  if (kind == 1.0) p.y += sin(uTime * 1.7 + aPos.x * 0.9 + aPos.z * 0.7) * 0.07 * life;
  if (kind == 2.0) p.x += sin(uTime * 1.3 + aPos.z * 0.8) * 0.07 * life;
  if (kind == 3.0) {
    float a = uTime * 0.07; float cs = cos(a); float sn = sin(a);
    p.xz = mat2(cs, -sn, sn, cs) * p.xz; p.y += sin(uTime * 0.6 + rnd * 6.0) * 0.12;
  }
  if (kind == 4.0) { p.x += (sin(uTime * 0.8) * 0.5 + 0.5) * 4.0 * life; p.y += abs(sin(uTime * 5.2)) * 0.5 * life; }
  if (kind == 5.0) p.y += sin(uTime * 1.2 + aPos.x * 0.35) * 0.22;
  vec3 from = vec3(aPos.x * 2.3 + (rnd - 0.5) * 9.0, -10.0, aPos.z * 2.3 + (fract(rnd * 7.31) - 0.5) * 9.0);
  p = mix(from, p, e);
  p += normalize(aPos + vec3(0.01, 0.6, 0.01)) * uExplode * (1.5 + rnd * 8.0);
  vec4 world = modelMatrix * vec4(position * size + p, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  vFs = abs(normal.x) > 0.5 ? size.zy : (abs(normal.y) > 0.5 ? size.xz : size.xy);
  float lum = dot(aColor, vec3(0.3, 0.59, 0.11));
  vec3 col = mix(uPaper, mix(uGreyLo, uGreyHi, lum), k1);
  float glow = kind == 6.0 ? 1.0 : 0.0;
  vCol = mix(col, aColor * mix(uDim, 1.0, glow), k2);
  vSketch = 1.0 - k1;
  vGlow = glow * k2 * (0.5 + 0.5 * sin(uTime * 2.4 + rnd * 6.0));
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uInk; uniform float uPx;
varying vec3 vCol; varying vec3 vN; varying vec2 vUv; varying vec2 vFs; varying float vSketch; varying float vGlow;
void main() {
  float l = dot(normalize(vN), normalize(vec3(-0.45, 0.8, 0.5)));
  float tone = mix(0.66, 1.0, smoothstep(-0.35, 0.75, l));
  vec3 col = vCol * mix(tone, mix(0.93, 1.0, tone), vSketch);
  float hatch = step(0.6, fract((gl_FragCoord.x + gl_FragCoord.y) / (5.0 * uPx))) * (1.0 - smoothstep(0.0, 0.35, l));
  col = mix(col, uInk, hatch * 0.3 * vSketch);
  float d = min(min(vUv.x, 1.0 - vUv.x) * vFs.x, min(vUv.y, 1.0 - vUv.y) * vFs.y);
  float w = mix(0.03, 0.05, vSketch); float aa = fwidth(d);
  float edge = 1.0 - smoothstep(w - aa, w + aa, d);
  col = mix(col, mix(col * 0.55, uInk, vSketch), edge * mix(0.55, 0.92, vSketch));
  col += vGlow * vec3(0.22, 0.16, 0.04);
  gl_FragColor = vec4(col, 1.0);
}`;

const rgb = (hex: number) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255] as const;
const THEME = {
  light: { paper: 0xfffdf9, ink: 0x14110f, lo: 0x9a9da3, hi: 0xdfe1e4, dim: 1 },
  dark: { paper: 0x1b1d24, ink: 0xe9e5df, lo: 0x3a3e48, hi: 0x8d929c, dim: 0.9 },
};

export function JamWorld({ className = "", controls = true }: { className?: string; controls?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ go: (i: number) => void; replay: () => void } | null>(null);
  const [stage, setStage] = useState(2);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let dead = false;
    let cleanup = () => {};
    (async () => {
      const T = await import("three");
      if (dead || !canvas.current || !wrap.current) return;
      const el = canvas.current, box = wrap.current;
      let renderer: InstanceType<typeof T.WebGLRenderer>;
      try { renderer = new T.WebGLRenderer({ canvas: el, alpha: true, antialias: true, powerPreference: "high-performance" }); }
      catch { setFailed(true); return; }
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const px = Math.min(devicePixelRatio || 1, 2);
      renderer.setPixelRatio(px);
      renderer.setClearColor(0x000000, 0);

      // Tek InstancedBufferGeometry: tüm vokseller tek çizim çağrısı
      const voxels = buildWorld();
      const n = voxels.length;
      const base = new T.BoxGeometry(1, 1, 1);
      const geo = new T.InstancedBufferGeometry();
      geo.index = base.index;
      geo.setAttribute("position", base.getAttribute("position"));
      geo.setAttribute("normal", base.getAttribute("normal"));
      geo.setAttribute("uv", base.getAttribute("uv"));
      const pos = new Float32Array(n * 3), size = new Float32Array(n * 3), col = new Float32Array(n * 3), meta = new Float32Array(n * 4);
      let seed = 7;
      const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      voxels.forEach((v, i) => {
        pos.set(v.p, i * 3); size.set(v.s, i * 3); col.set(rgb(v.c), i * 3);
        const r = rand();
        meta.set([Math.min(1, Math.max(0, (v.p[1] + 8) / 19)) * 0.65 + r * 0.35, Math.min(1, Math.hypot(v.p[0], v.p[2]) / 8.5), v.k, r], i * 4);
      });
      geo.setAttribute("aPos", new T.InstancedBufferAttribute(pos, 3));
      geo.setAttribute("aSize", new T.InstancedBufferAttribute(size, 3));
      geo.setAttribute("aColor", new T.InstancedBufferAttribute(col, 3));
      geo.setAttribute("aMeta", new T.InstancedBufferAttribute(meta, 4));
      geo.instanceCount = n;

      const uni = {
        uTime: { value: 0 }, uBuild: { value: still ? 1 : 0 }, uStage: { value: still ? 2 : 0 }, uExplode: { value: 0 }, uDim: { value: 1 }, uPx: { value: px },
        uPaper: { value: new T.Vector3() }, uInk: { value: new T.Vector3() }, uGreyLo: { value: new T.Vector3() }, uGreyHi: { value: new T.Vector3() },
      };
      const mat = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: uni });
      const mesh = new T.Mesh(geo, mat);
      mesh.frustumCulled = false;
      const island = new T.Group();
      island.add(mesh);
      island.position.y = -1.6;
      const scene = new T.Scene();
      scene.add(island);
      const cam = new T.PerspectiveCamera(26, 1, 1, 200);

      const theme = () => {
        const t = document.documentElement.classList.contains("dark") ? THEME.dark : THEME.light;
        uni.uPaper.value.set(...rgb(t.paper)); uni.uInk.value.set(...rgb(t.ink));
        uni.uGreyLo.value.set(...rgb(t.lo)); uni.uGreyHi.value.set(...rgb(t.hi)); uni.uDim.value = t.dim;
      };
      theme();
      const themeWatch = new MutationObserver(() => { theme(); if (still) draw(); });
      themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

      const fit = () => {
        const w = box.clientWidth, h = box.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        cam.aspect = w / h;
        const half = Math.max(11.8, 11 / cam.aspect);
        const dist = half / Math.tan((cam.fov * Math.PI) / 360);
        cam.position.set(0, dist * 0.42, dist * 0.91);
        cam.lookAt(0, 0.6, 0);
        cam.updateProjectionMatrix();
        if (still) draw();
      };

      // Girdi: imleç eğimi + sürükleyerek çevirme (dikey kaydırma serbest)
      const ptr = { x: 0, y: 0, tx: 0, ty: 0, yaw: 0, vel: 0, drag: false, last: 0 };
      const onMove = (e: PointerEvent) => {
        ptr.tx = (e.clientX / innerWidth - 0.5) * 2; ptr.ty = (e.clientY / innerHeight - 0.5) * 2;
        if (ptr.drag) { const dx = e.clientX - ptr.last; ptr.last = e.clientX; ptr.yaw += dx * 0.008; ptr.vel = dx * 0.008; }
      };
      const onDown = (e: PointerEvent) => { ptr.drag = true; ptr.last = e.clientX; el.setPointerCapture(e.pointerId); box.dataset.grab = ""; };
      const onUp = () => { ptr.drag = false; delete box.dataset.grab; };
      addEventListener("pointermove", onMove, { passive: true });
      el.addEventListener("pointerdown", onDown);
      addEventListener("pointerup", onUp);
      addEventListener("pointercancel", onUp);

      const clock = new T.Clock();
      let raf = 0, visible = true;
      function draw() {
        const t = still ? 8 : clock.getElapsedTime();
        uni.uTime.value = t;
        const rect = box.getBoundingClientRect();
        const away = still ? 0 : Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height)));
        uni.uExplode.value = away * away * 1.4;
        ptr.x += (ptr.tx - ptr.x) * 0.06; ptr.y += (ptr.ty - ptr.y) * 0.06;
        if (!ptr.drag) { ptr.yaw += ptr.vel; ptr.vel *= 0.94; }
        island.rotation.y = -0.62 + Math.sin(t * 0.22) * 0.3 + ptr.yaw + ptr.x * 0.22 + away * 1.1;
        island.rotation.x = ptr.y * 0.08;
        island.position.y = -1.6 + Math.sin(t * 0.9) * 0.18 + away * 3;
        renderer.render(scene, cam);
      }
      const loop = () => { raf = 0; if (!visible || document.hidden) return; draw(); raf = requestAnimationFrame(loop); };
      const kick = () => { if (!still && !raf) raf = requestAnimationFrame(loop); };
      const seen = new IntersectionObserver(([en]) => { visible = en.isIntersecting; kick(); }, { rootMargin: "120px" });
      seen.observe(box);
      document.addEventListener("visibilitychange", kick);
      const resize = new ResizeObserver(fit);
      resize.observe(box);
      fit();

      // Aşamalar: kurulum, ardından boyama dalgaları
      let tl: gsap.core.Timeline | null = null;
      const go = (i: number) => {
        tl?.kill(); setStage(i);
        if (still) { uni.uStage.value = i; draw(); return; }
        gsap.to(uni.uStage, { value: i, duration: 0.5 + Math.abs(uni.uStage.value - i) * 0.9, ease: "power2.inOut", overwrite: true });
      };
      const replay = () => {
        if (still) return;
        tl?.kill(); gsap.killTweensOf(uni.uStage);
        uni.uBuild.value = 0; uni.uStage.value = 0; setStage(0);
        tl = gsap.timeline()
          .to(uni.uBuild, { value: 1, duration: 2.4, ease: "power1.out" })
          .call(() => setStage(1), [], 2.3).to(uni.uStage, { value: 1, duration: 1.5, ease: "power2.inOut" }, 2.3)
          .call(() => setStage(2), [], 4.3).to(uni.uStage, { value: 2, duration: 1.7, ease: "power2.inOut" }, 4.3);
      };
      api.current = { go, replay };
      if (still) draw(); else { replay(); kick(); }
      setReady(true);

      cleanup = () => {
        cancelAnimationFrame(raf); tl?.kill(); gsap.killTweensOf(uni.uStage); gsap.killTweensOf(uni.uBuild);
        seen.disconnect(); resize.disconnect(); themeWatch.disconnect();
        removeEventListener("pointermove", onMove); removeEventListener("pointerup", onUp); removeEventListener("pointercancel", onUp);
        el.removeEventListener("pointerdown", onDown); document.removeEventListener("visibilitychange", kick);
        geo.dispose(); base.dispose(); mat.dispose(); renderer.dispose();
        api.current = null;
      };
    })().catch(() => setFailed(true));
    return () => { dead = true; cleanup(); };
  }, []);

  if (failed) return <div className={`grid place-items-center ${className}`}><JamCube /></div>;

  return (
    <div className={`jam-world ${className}`} data-ready={ready ? "" : undefined}>
      <div ref={wrap} className="jam-world-stage">
        <canvas ref={canvas} role="img" aria-label="Kâğıttaki noktalardan kurulup renklenen, sürüklenerek çevrilebilen küçük bir oyun adası" />
        <div className="jam-world-shadow" aria-hidden />
      </div>
      {controls && <div className="jam-world-ui">
        <div className="jam-world-steps" role="group" aria-label="Dünyanın aşaması">
          {STAGES.map((s, i) => (
            <button key={s.label} type="button" aria-pressed={stage === i} data-done={i < stage ? "" : undefined} onClick={() => api.current?.go(i)} className="jam-step">
              <span className="font-mono tabular-nums opacity-60">0{i + 1}</span>{s.label}
            </button>
          ))}
          <button type="button" onClick={() => api.current?.replay()} className="jam-step jam-replay" aria-label="Dünyayı baştan kur"><RotateCcw className="h-3.5 w-3.5" aria-hidden /></button>
        </div>
        <p className="jam-world-note" aria-live="polite"><span key={stage}>{STAGES[stage].note}</span> <span className="hidden text-muted/70 sm:inline">Sürükle, çevir.</span></p>
      </div>}
    </div>
  );
}
