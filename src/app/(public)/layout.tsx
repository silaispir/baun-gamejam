import { PublicHeader, PublicFooter } from "@/components/layout/PublicHeader";
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (<><PublicHeader /><main id="main">{children}</main><PublicFooter /></>);
}
