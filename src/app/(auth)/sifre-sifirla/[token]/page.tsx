import { SetPasswordForm } from "@/components/layout/SetPasswordForm";
export const metadata = { title: "Şifre sıfırla" };
export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (<><h1 className="text-[52px] leading-[0.92] sm:text-[60px]">Yeni şifre belirle</h1><p className="mt-1 text-sm text-muted">Bu bağlantı yalnızca bir kez kullanılabilir.</p><SetPasswordForm token={token} type="PASSWORD_RESET" /></>);
}
