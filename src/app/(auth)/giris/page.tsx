import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Field } from "@/components/ui";
import { loginAction } from "@/server/auth-actions";
import { DemoLogin } from "@/components/auth/DemoLogin";

export const metadata = { title: "Giriş" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; sifirlandi?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <div className="eyebrow">Giriş</div>
      <h1 className="mt-3 text-[32px] font-semibold leading-tight">Tekrar hoş geldin</h1>
      <p className="mt-2 text-[15px] text-muted">Üniversite e-postan ve şifrenle giriş yap.</p>
      {sp.sifirlandi && <p className="mt-4 rounded-xl border border-success/25 bg-success/10 px-3 py-2 text-sm text-success">Şifreniz belirlendi. Yeni şifrenizle giriş yapabilirsiniz.</p>}
      <ActionForm action={loginAction} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={sp.next ?? ""} />
        <Field label="E-posta" htmlFor="email"><input id="email" name="email" type="email" autoComplete="email" required className="input" placeholder="ogrenci@ogr.balikesir.edu.tr" /></Field>
        <Field label="Şifre" htmlFor="password"><input id="password" name="password" type="password" autoComplete="current-password" required className="input" /></Field>
        <div className="flex justify-end"><Link href="/sifremi-unuttum" className="link text-sm">Şifremi unuttum</Link></div>
        <SubmitButton className="btn-ink w-full py-2.5" pendingText="Giriş yapılıyor…">Giriş yap</SubmitButton>
      </ActionForm>
      {process.env.DEMO_MODE === "1" && <DemoLogin password={process.env.DEMO_PASSWORD ?? "Demo12345!"} />}
      <p className="mt-6 text-center text-sm text-muted">Hesabın yok mu? <Link href="/kayit" className="link">Kayıt ol</Link></p>
    </>
  );
}
