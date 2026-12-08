import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Field } from "@/components/ui";
import { forgotPasswordAction } from "@/server/auth-actions";

export const metadata = { title: "Şifremi unuttum" };
export default function ForgotPage() {
  return (
    <>
      <h1 className="text-[28px] font-semibold leading-tight">Şifreni mi unuttun?</h1>
      <p className="mt-1 text-sm text-muted">E-posta adresini gir, 30 dakika geçerli tek kullanımlık bir sıfırlama bağlantısı gönderelim.</p>
      <ActionForm action={forgotPasswordAction} className="mt-6 space-y-4">
        <Field label="E-posta" htmlFor="email"><input id="email" name="email" type="email" required className="input" /></Field>
        <SubmitButton className="btn-ink w-full py-2.5">Bağlantı gönder</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm"><Link href="/giris" className="link">Girişe dön</Link></p>
    </>
  );
}
