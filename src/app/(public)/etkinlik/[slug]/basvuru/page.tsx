import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarClock, MailWarning, CheckCircle2 } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isUniversityEmail, allowedEmailDomains } from "@/lib/validators";
import { fmtDateTime } from "@/lib/format";
import { APP_STATUS_LABEL, CATEGORY_LABEL } from "@/lib/constants";
import { Card, CardBody, CardHeader, StatusBadge } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { ApplicationFields } from "@/components/applications/ApplicationFields";
import { submitApplication, updateApplication } from "@/server/applications";
import { parseStoredTranscript, transcriptPreview } from "@/server/transcript";

export const metadata = { title: "Başvuru" };
export const dynamic = "force-dynamic";

function Notice({ icon, title, children, action }: { icon: React.ReactNode; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card><CardBody className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand/10 text-brand">{icon}</div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="max-w-md text-sm text-muted">{children}</div>
      {action}
    </CardBody></Card>
  );
}

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await db.event.findUnique({ where: { slug } });
  if (!event || event.status === "DRAFT") notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/giris?next=${encodeURIComponent(`/etkinlik/${slug}/basvuru`)}`);
  if (user.mustChangePassword) redirect("/hesap/sifre?zorunlu=1");

  const now = new Date();
  const open = event.status === "PUBLISHED" && now >= event.applicationStart && now <= event.applicationEnd;
  const existing = await db.application.findUnique({ where: { eventId_userId: { eventId: event.id, userId: user.id } }, include: { faculty: true, department: true } });

  const head = (
    <div className="mb-8">
      <Link href={`/etkinlik/${slug}`} className="text-sm text-muted hover:text-fg">← {event.name}</Link>
      <h1 className="mt-2 text-3xl font-bold">Başvuru formu</h1>
      <p className="mt-1 text-sm text-muted">Başvuru dönemi: {fmtDateTime(event.applicationStart)} – {fmtDateTime(event.applicationEnd)}</p>
    </div>
  );
  const wrap = (children: React.ReactNode) => <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">{head}{children}</div>;

  if (!isUniversityEmail(user.email)) {
    return wrap(<Notice icon={<MailWarning className="h-6 w-6" />} title="Üniversite e-postası gerekli"
      action={<Link href="/panel/hesap" className="btn-secondary">Hesabım</Link>}>
      Başvuru yalnızca üniversite e-posta adresi ({allowedEmailDomains().map((d) => "@" + d).join(", ")}) ile kayıtlı hesaplarla yapılabilir. Mevcut hesabınızın e-postası bu alan adlarından birine ait değil.
    </Notice>);
  }
  if (!user.emailVerifiedAt) {
    return wrap(<Notice icon={<MailWarning className="h-6 w-6" />} title="E-posta adresinizi doğrulayın"
      action={<Link href="/panel" className="btn-secondary">Panele dön</Link>}>
      Başvuru yapabilmek için <strong>{user.email}</strong> adresine gönderilen doğrulama bağlantısına tıklamanız gerekir. Bağlantı gelmediyse gereksiz/spam klasörünü kontrol edin.
    </Notice>);
  }

  if (existing && !(open && existing.status === "SUBMITTED")) {
    return wrap(
      <Card>
        <CardHeader title="Başvurunuz" description={open ? "Değerlendirme başladığı için başvurunuz artık düzenlenemez." : "Başvuru süresi sona erdi; başvurunuz salt okunurdur."} action={<StatusBadge status={existing.status} labels={APP_STATUS_LABEL} />} />
        <CardBody>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            {[["Ad soyad", existing.fullName], ["Kategori", CATEGORY_LABEL[existing.category]], ["Fakülte", existing.faculty.name], ["Bölüm", existing.department.name], ["Sınıf", `${existing.classYear}. sınıf`], ["GNO", existing.gpa.toFixed(2)], ["Başvuru tarihi", fmtDateTime(existing.createdAt)]].map(([k, v]) => (
              <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-6"><Link href="/panel/basvurularim" className="btn-primary">Sonuç takibi</Link></div>
        </CardBody>
      </Card>,
    );
  }
  if (!open) {
    const before = now < event.applicationStart && event.status === "PUBLISHED";
    return wrap(<Notice icon={<CalendarClock className="h-6 w-6" />} title={before ? "Başvurular henüz başlamadı" : "Başvuru dönemi kapalı"}
      action={<Link href={`/etkinlik/${slug}`} className="btn-secondary">Etkinlik sayfası</Link>}>
      {before ? `Başvurular ${fmtDateTime(event.applicationStart)} tarihinde açılacak.` : "Bu etkinlik için başvuru alımı sona erdi veya etkinlik başvuruya kapalı."}
    </Notice>);
  }

  const fields = await db.formField.findMany({ where: { eventId: event.id, enabled: true }, orderBy: { order: "asc" } });
  const stored = parseStoredTranscript(existing?.transcriptData);
  const current = stored ? transcriptPreview(stored) : null;

  return wrap(
    <Card>
      <CardBody>
        {existing && (
          <p className="mb-6 flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 px-3 py-2 text-sm text-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Başvurunuz alındı. {fmtDateTime(event.applicationEnd)} tarihine kadar aşağıdaki bilgileri güncelleyebilirsiniz.
          </p>
        )}
        {process.env.DEMO_MODE === "1" && (
          <p className="mb-6 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
            Demo modu: Demo öğrenci hesabı (öğrenci no 202299999) için <a href="/demo/sentetik-transkript-demo-ogrenci.pdf" download className="font-semibold underline">sentetik transkript PDF&apos;ini indirip</a> aşağıya yükleyebilirsiniz. Gerçek öğrenci verisi değildir.
          </p>
        )}
        <ActionForm action={existing ? updateApplication : submitApplication}>
          <ApplicationFields eventId={event.id} email={user.email} fields={fields} defaults={existing ?? undefined} current={current} />
          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-border pt-6">
            <SubmitButton className="btn-primary" pendingText="Gönderiliyor…">{existing ? "Başvuruyu güncelle" : "Başvuruyu gönder"}</SubmitButton>
            <p className="text-xs text-muted">Gönderdiğiniz bilgiler yalnızca etkinlik organizatörleri tarafından değerlendirme amacıyla kullanılır.</p>
          </div>
        </ActionForm>
      </CardBody>
    </Card>,
  );
}
