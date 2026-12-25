import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { verifyEmail } from "@/server/auth-actions";
export const metadata = { title: "E-posta doğrulama" };
export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ok = await verifyEmail(token);
  return (
    <div className="text-center">
      {ok ? <CheckCircle2 className="mx-auto h-12 w-12 text-success" /> : <XCircle className="mx-auto h-12 w-12 text-danger" />}
      <h1 className="text-[52px] leading-[0.92] sm:text-[60px]">{ok ? "E-posta doğrulandı" : "Bağlantı geçersiz"}</h1>
      <p className="mt-3 text-[16px] text-muted">{ok ? "Artık giriş yapıp etkinliklere başvurabilirsin." : "Bağlantı kullanılmış ya da süresi dolmuş olabilir."}</p>
      <Link href="/giris" className="btn-primary mt-6">Girişe git</Link>
    </div>
  );
}
