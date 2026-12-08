import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/ui/client";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-[#0b0a14] lg:block">
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="absolute -left-20 top-20 h-96 w-96 rounded-full bg-violet-600/40 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-amber-500/25 blur-[120px]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="[&_*]:!text-white"><Logo /></div>
          <div>
            <p className="mb-4 inline-block rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs tracking-widest text-violet-200">BALIKESİR ÜNİVERSİTESİ</p>
            <h2 className="font-display text-5xl font-bold leading-[1.05]">Fikirden oynanabilir<br /> oyuna <span className="bg-gradient-to-r from-violet-400 to-amber-300 bg-clip-text text-transparent">48 saatte.</span></h2>
            <p className="mt-5 max-w-md text-white/60">Eğitim kampı, takım oluşturma, teslim ve jüri değerlendirmesi — tek platformda.</p>
          </div>
          <div className="grid grid-cols-3 gap-4 text-sm">
            {[["Başvuru", "Kolay & güvenli"], ["Eğitim", "QR yoklama"], ["Jam", "Canlı teslim"]].map(([a, b]) => (
              <div key={a} className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur"><div className="font-semibold">{a}</div><div className="text-white/50">{b}</div></div>
            ))}
          </div>
        </div>
      </div>
      <main id="main" className="relative flex flex-col">
        <div className="flex items-center justify-between p-5 lg:justify-end"><div className="lg:hidden"><Logo /></div><ThemeToggle /></div>
        <div className="flex flex-1 items-center justify-center px-5 pb-16"><div className="w-full max-w-sm">{children}</div></div>
      </main>
    </div>
  );
}
