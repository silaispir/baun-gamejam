import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Field } from "@/components/ui";
import { registerAction } from "@/server/auth-actions";
import { allowedEmailDomains } from "@/lib/validators";

export const metadata = { title: "Kayıt ol" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-[52px] leading-[0.92] sm:text-[60px]">Hesap oluştur</h1>
      <p className="mt-3 text-[16px] text-muted">Yalnızca BAÜN öğrencileri üniversite e-postasıyla kayıt olabilir ({allowedEmailDomains().map((d) => "@" + d).join(", ")}).</p>
      <ActionForm action={registerAction} className="mt-6 space-y-4" resetOnSuccess>
        <Field label="Ad soyad" htmlFor="name" required><input id="name" name="name" required autoComplete="name" className="input" /></Field>
        <Field label="Üniversite e-postası" htmlFor="email" required><input id="email" name="email" type="email" required autoComplete="email" className="input" placeholder="2021xxxxxx@ogr.balikesir.edu.tr" /></Field>
        <Field label="Şifre" htmlFor="password" required hint="En az 10 karakter, harf ve rakam içermeli."><input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="input" /></Field>
        <Field label="Şifre (tekrar)" htmlFor="password2" required><input id="password2" name="password2" type="password" required autoComplete="new-password" className="input" /></Field>
        <SubmitButton className="btn-primary w-full py-3" pendingText="Kaydediliyor…">Kayıt ol</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm text-muted">Zaten hesabın var mı? <Link href="/giris" className="link">Giriş yap</Link></p>
    </>
  );
}
