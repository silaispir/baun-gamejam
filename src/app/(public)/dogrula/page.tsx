import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Card, CardBody, Field } from "@/components/ui";

export const metadata: Metadata = { title: "Belge doğrulama", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const c = code?.trim();
  if (c && /^[A-Za-z0-9-]{6,40}$/.test(c)) redirect(`/dogrula/${encodeURIComponent(c.toUpperCase())}`);
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-brand/10 text-brand"><ShieldCheck className="h-7 w-7" /></div>
        <h1 className="text-2xl font-bold sm:text-3xl">Belge doğrulama</h1>
        <p className="mt-2 text-sm text-muted">Belge üzerindeki kodu (ör. BAUN-2026-AB12-CD34) girerek belgenin geçerliliğini kontrol edin.</p>
      </div>
      <Card>
        <CardBody>
          <form method="get" action="/dogrula" className="space-y-4">
            <Field label="Belge kodu" htmlFor="code" required error={c ? "Geçersiz kod biçimi. Kodu belge üzerindeki gibi girin." : undefined}>
              <input id="code" name="code" className="input font-mono uppercase" placeholder="BAUN-2026-XXXX-XXXX" required maxLength={40} defaultValue={c ?? ""} autoComplete="off" />
            </Field>
            <button type="submit" className="btn-primary w-full">Doğrula</button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
