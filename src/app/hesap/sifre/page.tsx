import { requireUser } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Field } from "@/components/ui";
import { Logo } from "@/components/layout/Logo";
import { changePasswordAction } from "@/server/auth-actions";

export const metadata = { title: "Şifre değiştir" };
export default async function ChangePasswordPage({ searchParams }: { searchParams: Promise<{ zorunlu?: string }> }) {
  const user = await requireUser({ allowMustChange: true });
  const forced = (await searchParams).zorunlu === "1" || user.mustChangePassword;
  return (
    <main id="main" className="flex min-h-screen items-center justify-center px-5">
      <div className="card w-full max-w-md p-8">
        <Logo />
        <h1 className="mt-6 text-2xl font-bold">Şifre değiştir</h1>
        {forced && <p className="mt-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">Geçici şifreyle giriş yaptınız. Devam etmek için yeni bir şifre belirlemeniz zorunludur.</p>}
        <ActionForm action={changePasswordAction} className="mt-6 space-y-4">
          <Field label={forced ? "Geçici şifre" : "Mevcut şifre"} htmlFor="current"><input id="current" name="current" type="password" required className="input" autoComplete="current-password" /></Field>
          <Field label="Yeni şifre" htmlFor="password" hint="En az 10 karakter, harf ve rakam."><input id="password" name="password" type="password" required minLength={10} className="input" autoComplete="new-password" /></Field>
          <Field label="Yeni şifre (tekrar)" htmlFor="password2"><input id="password2" name="password2" type="password" required className="input" autoComplete="new-password" /></Field>
          <SubmitButton className="btn-primary w-full">Şifreyi güncelle</SubmitButton>
        </ActionForm>
      </div>
    </main>
  );
}
