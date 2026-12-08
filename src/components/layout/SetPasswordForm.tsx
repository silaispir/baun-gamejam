import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Field } from "@/components/ui";
import { resetPasswordAction } from "@/server/auth-actions";

export function SetPasswordForm({ token, type }: { token: string; type: "PASSWORD_RESET" | "ACTIVATION" }) {
  return (
    <ActionForm action={resetPasswordAction} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="type" value={type} />
      <Field label="Yeni şifre" htmlFor="password" hint="En az 10 karakter, harf ve rakam."><input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="input" /></Field>
      <Field label="Yeni şifre (tekrar)" htmlFor="password2"><input id="password2" name="password2" type="password" required autoComplete="new-password" className="input" /></Field>
      <SubmitButton className="btn-ink w-full py-2.5">Şifreyi kaydet</SubmitButton>
    </ActionForm>
  );
}
