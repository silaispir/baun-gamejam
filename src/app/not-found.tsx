import Link from "next/link";
import { CampusStrip } from "@/components/scene/Campus";

export default function NotFound() {
  return (
    <main id="main">
      <CampusStrip hour={1.5} px={4} label="Sayfa bulunamadı">
        <div className="mx-auto flex min-h-screen max-w-7xl flex-col items-start px-5 pt-[14vh] sm:px-8">
          <h1 className="max-w-[9ch] font-display text-[clamp(60px,9vw,130px)] leading-[0.82]">Sayfa bulunamadı</h1>
          <p className="mt-6 max-w-[42ch] text-[18px] font-medium">Bu adreste ışık yanmıyor. Sayfa taşınmış, kaldırılmış ya da erişim iznin olmayabilir.</p>
          <div className="mt-7 flex flex-wrap gap-3 text-fg">
            <Link href="/" className="btn-primary">Ana sayfaya dön</Link>
            <Link href="/panel" className="btn-secondary">Panelim</Link>
          </div>
        </div>
      </CampusStrip>
    </main>
  );
}
