/**
 * Etkinlik banner'ı arka planı: etkinlik temasının renkleriyle sakin bir "48 saat" kadranı.
 * 48 saat çentiği olan halka, dönen geri sayım yayı ve yörüngede dolaşan dört takım rolü (programcı, tasarımcı,
 * sanatçı, ses) noktası. Saf SVG + CSS (istemci JS yok); seed ile hafif varyasyon; hareketi azalt tercihinde durur.
 */

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const CX = 285, CY = 125;
const ROLES = ["#38bdf8", "#f59e0b", "#c084fc", "#34d399"];

export function EventStage({ seed, primary, accent, className = "" }: { seed: string; primary: string; accent: string; className?: string }) {
  const h = hash(seed);
  const tilt = (h % 360);
  return (
    <div className={`ev-stage pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <div className="absolute inset-0" style={{ background: `radial-gradient(70% 120% at 80% 10%, ${primary}70, transparent 62%), radial-gradient(60% 90% at 100% 100%, ${accent}38, transparent 60%), radial-gradient(50% 80% at 0% 100%, ${primary}30, transparent 60%)` }} />
      <div className="ev-grid absolute inset-0" />
      <svg viewBox="0 0 400 250" preserveAspectRatio="xMaxYMid meet" className="absolute inset-0 h-full w-full">
        <defs>
          <radialGradient id={`evcore-${h}`}><stop offset="0" stopColor={accent} stopOpacity="0.9" /><stop offset="1" stopColor={accent} stopOpacity="0" /></radialGradient>
          <linearGradient id={`evsweep-${h}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={accent} stopOpacity="0" /><stop offset="1" stopColor={accent} /></linearGradient>
        </defs>
        {/* Halkalar */}
        {[34, 62, 92, 118].map((r, i) => <circle key={r} cx={CX} cy={CY} r={r} fill="none" stroke="#fff" strokeOpacity={0.07 + i * 0.02} strokeDasharray={i === 2 ? "2 5" : undefined} />)}
        {/* 48 saat çentiği: her 6 saatte bir uzun */}
        <g transform={`rotate(${tilt % 30} ${CX} ${CY})`}>
          {Array.from({ length: 48 }, (_, i) => {
            const a = (i / 48) * Math.PI * 2, long = i % 6 === 0, r1 = long ? 70 : 74, r2 = 80;
            return <line key={i} x1={CX + Math.cos(a) * r1} y1={CY + Math.sin(a) * r1} x2={CX + Math.cos(a) * r2} y2={CY + Math.sin(a) * r2} stroke="#fff" strokeOpacity={long ? 0.5 : 0.2} strokeWidth={long ? 1.6 : 1} strokeLinecap="round" />;
          })}
        </g>
        {/* Dönen geri sayım yayı */}
        <g className="ev-sweep">
          <circle cx={CX} cy={CY} r="92" fill="none" stroke={`url(#evsweep-${h})`} strokeWidth="3" strokeLinecap="round" strokeDasharray="150 430" />
          <circle cx={CX + 92} cy={CY} r="4" fill="#fff" />
        </g>
        {/* Yörüngedeki takım rolleri */}
        {ROLES.map((c, i) => (
          <g key={c} className={`ev-orbit ev-o${i}`} style={{ transformOrigin: `${CX}px ${CY}px` }}>
            <circle cx={CX + (i % 2 ? 62 : 118) * Math.cos((i * Math.PI) / 2 + h)} cy={CY + (i % 2 ? 62 : 118) * Math.sin((i * Math.PI) / 2 + h)} r={i % 2 ? 4 : 5.5} fill={c} stroke="#0b1120" strokeWidth="2" />
          </g>
        ))}
        {/* Merkez */}
        <circle cx={CX} cy={CY} r="34" fill={`url(#evcore-${h})`} className="ev-core" />
        <circle cx={CX} cy={CY} r="9" fill="#fff" fillOpacity="0.9" />
        <circle cx={CX} cy={CY} r="4" fill={primary} />
      </svg>
    </div>
  );
}
