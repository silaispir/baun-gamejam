import { PublicHeader, PublicFooter } from "@/components/layout/PublicHeader";
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (<div className="sketch min-h-screen"><PublicHeader /><main id="main">{children}</main><PublicFooter /></div>);
}
