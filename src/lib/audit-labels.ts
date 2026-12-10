/** Denetim kaydı işlem kodlarının Türkçe karşılıkları (kod veritabanında değişmeden saklanır). */
export const AUDIT_LABEL: Record<string, string> = {
  LOGIN: "Giriş yapıldı", LOGIN_FAILED: "Başarısız giriş", REGISTER: "Hesap oluşturuldu", PASSWORD_CHANGED: "Şifre değiştirildi",
  PASSWORD_RESET_SENT: "Şifre sıfırlama gönderildi", SESSIONS_REVOKED: "Oturumlar kapatıldı", EMAIL_VERIFIED: "E-posta doğrulandı",
  USER_UNLOCKED: "Hesap kilidi kaldırıldı", STUDENT_VERIFIED: "Öğrenci durumu doğrulandı", STAFF_CREATED: "Ekip hesabı açıldı",
  ROLE_GRANTED: "Rol verildi", ROLE_REMOVED: "Rol kaldırıldı",
  EVENT_UPDATED: "Etkinlik güncellendi", EVENT_CONFIG_UPDATED: "Etkinlik ayarları güncellendi", THEME_VERSION_CREATED: "Tema sürümü oluşturuldu", THEME_ACTIVATED: "Tema etkinleştirildi",
  FACULTY_CREATED: "Fakülte eklendi", FACULTY_RENAMED: "Fakülte adı değişti", FACULTY_DELETED: "Fakülte silindi",
  DEPARTMENT_CREATED: "Bölüm eklendi", DEPARTMENT_RENAMED: "Bölüm adı değişti", DEPARTMENT_DELETED: "Bölüm silindi",
  FORMFIELD_CREATED: "Form alanı eklendi", FORMFIELD_UPDATED: "Form alanı güncellendi", FORMFIELD_DELETED: "Form alanı silindi", FAQ_DELETED: "SSS silindi",
  APPLICATION_SUBMITTED: "Başvuru yapıldı", APPLICATION_UPDATED: "Başvuru güncellendi", APPLICATION_SCORED: "Başvuru puanlandı", APPLICATION_NOTE: "Başvuruya not eklendi",
  APPLICATION_ACCEPTED: "Başvuru kabul edildi", APPLICATIONS_EXPORTED: "Başvurular dışa aktarıldı", MANUAL_DECISION: "Gerekçeli manuel karar",
  RECOMMENDATION_APPLIED: "Seçim önerisi uygulandı", SCORES_RECOMPUTED: "Puanlar yeniden hesaplandı", GITHUB_BULK_REFRESH: "GitHub verileri çekildi",
  CRITERION_CREATED: "Kriter eklendi", CRITERION_UPDATED: "Kriter güncellendi", CRITERION_DELETED: "Kriter silindi",
  INVITATION_CONFIRMED: "Katılım onaylandı", INVITATION_DECLINED: "Katılım reddedildi", INVITATION_EXPIRED: "Davet süresi doldu",
  EMAIL_RETRY: "E-posta yeniden denendi", OUTBOX_PROCESSED: "E-posta kuyruğu işlendi", EMAIL_TEMPLATE_SAVED: "E-posta şablonu kaydedildi", EMAIL_TEMPLATE_DELETED: "E-posta şablonu silindi",
  ANNOUNCEMENT_CREATE: "Duyuru yayınlandı", ANNOUNCEMENT_DELETE: "Duyuru silindi", REMINDER_SENT: "Hatırlatma gönderildi",
  SESSION_DELETE: "Eğitim oturumu silindi", MATERIAL_ADD: "Materyal eklendi", MATERIAL_DELETE: "Materyal silindi", ACTUAL_MINUTES_APPROVE: "Gerçekleşen süre onaylandı",
  RATECARD_CREATE: "Ücret tarifesi eklendi", RATECARD_UPDATE: "Ücret tarifesi güncellendi", RATECARD_DELETE: "Ücret tarifesi silindi",
  PAYOUT_RECALC: "Hakediş yeniden hesaplandı", PAYOUT_APPROVE: "Hakediş onaylandı", PAYOUT_APPROVE_ALL: "Hakedişler toplu onaylandı", PAYOUT_PAID: "Ödeme yapıldı",
  PAYOUT_CORRECTION: "Hakediş düzeltildi", PAYOUT_EXPORT: "Hakediş raporu dışa aktarıldı",
  ATTENDANCE_QR_CREATE: "Yoklama QR'ı oluşturuldu", ATTENDANCE_CONFIG: "Devam koşulu güncellendi", ATTENDANCE_WARN: "Devamsızlık uyarısı",
  CREATIVE_CONFIG_SAVE: "Yaratıcı girdi ayarları", CREATIVE_SAVE: "Yaratıcı girdi kaydedildi",
  TEAM_CONFIG_SAVE: "Takım kuralları kaydedildi", TEAM_PREVIEW: "Takım ön izlemesi", TEAM_APPLY: "Takımlar oluşturuldu", TEAM_MEMBER_MOVE: "Üye takım değiştirdi", TEAM_WORKSPACE: "Takıma çalışma alanı tahsis edildi", RETENTION_PURGE: "Süresi dolan transkriptler silindi",
  TEAM_MEMBER_LEFT: "Üye takımdan ayrıldı", TEAM_PROFILE_UPDATE: "Takım profili güncellendi", TEAM_LOGO_UPDATE: "Takım logosu güncellendi", TEAM_TASKS_UPDATE: "Takım görevleri güncellendi",
  JAM_SETTINGS_SAVE: "Jam ayarları kaydedildi", JAM_DEADLINE_EXTEND: "Teslim süresi uzatıldı",
  TICKET_CREATE: "Destek talebi açıldı", TICKET_CLAIM: "Destek talebi üstlenildi", TICKET_RESPOND: "Destek talebi yanıtlandı",
  GAME_SUBMISSION: "Oyun sürümü yüklendi", GAME_FINALIZE: "Jüri sürümü kesinleşti",
  JURY_CRITERION_DELETE: "Jüri kriteri silindi", JURY_REMIND: "Jüriye hatırlatma", AWARD_SAVE: "Ödül kategorisi kaydedildi", AWARD_ASSIGN: "Ödül verildi", AWARD_DELETE: "Ödül silindi",
  MEDIA_UPLOAD: "Medya yüklendi", MEDIA_DELETE: "Medya silindi", MEDIA_REPORTS_RESOLVE: "Medya şikâyeti çözüldü", ALBUM_DELETE: "Albüm silindi",
  CERTIFICATES_GENERATE: "Belgeler üretildi", CERTIFICATE_REVOKE: "Belge iptal edildi",
  BUDGET_ITEM_CREATE: "Bütçe kalemi eklendi", BUDGET_ITEM_DELETE: "Bütçe kalemi silindi", EQUIPMENT_DELETE: "Ekipman silindi", SPONSOR_DELETE: "Sponsor silindi",
};

export function auditTone(action: string): "red" | "green" | "yellow" | "gray" {
  if (/FAILED|DELETE|REVOKE|REMOVED|DECLINED/.test(action)) return "red";
  if (/APPROVE|ACCEPTED|CONFIRMED|VERIFIED|PAID|ACTIVATED/.test(action)) return "green";
  if (/EXPIRED|WARN|CORRECTION|EXTEND|MANUAL/.test(action)) return "yellow";
  return "gray";
}
