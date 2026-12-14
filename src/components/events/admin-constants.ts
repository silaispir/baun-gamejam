export const EMAIL_TEMPLATE_KEYS: { key: string; label: string }[] = [
  { key: "EMAIL_VERIFY", label: "E-posta doğrulama" },
  { key: "PASSWORD_RESET", label: "Şifre sıfırlama" },
  { key: "APPLICATION_RECEIVED", label: "Başvuru alındı" },
  { key: "ACCEPTED", label: "Başvuru kabul" },
  { key: "WAITLIST", label: "Yedek listesi" },
  { key: "REJECTED", label: "Başvuru reddi" },
  { key: "ANNOUNCEMENT", label: "Duyuru" },
  { key: "REMINDER", label: "Hatırlatma" },
  { key: "ATTENDANCE_WARNING", label: "Devam durumu uyarısı" },
  { key: "STAFF_ACTIVATION", label: "Personel aktivasyonu" },
];
export const OUTBOX_STATUS_LABEL: Record<string, string> = { PENDING: "Bekliyor", SENT: "Gönderildi", FAILED: "Başarısız" };
