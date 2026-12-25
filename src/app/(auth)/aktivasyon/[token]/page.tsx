import { SetPasswordForm } from "@/components/layout/SetPasswordForm";
export const metadata = { title: "Hesap aktivasyonu" };
export default async function ActivationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (<><h1 className="text-[52px] leading-[0.92] sm:text-[60px]">Hesabını etkinleştir</h1><p className="mt-1 text-sm text-muted">Kampa hoş geldin! Hesabın için bir şifre belirle. Bağlantı süreli ve tek kullanımlıktır.</p><SetPasswordForm token={token} type="ACTIVATION" /></>);
}
