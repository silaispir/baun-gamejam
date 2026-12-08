export const EVENT_ROLES = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"] as const;
export type EventRoleName = (typeof EVENT_ROLES)[number];

export const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Sistem Yöneticisi",
  ORGANIZER: "Organizatör",
  INSTRUCTOR: "Eğitmen",
  ASSISTANT: "Yardımcı Eğitmen",
  JURY: "Jüri",
  PARTICIPANT: "Katılımcı",
  APPLICANT: "Başvuru Sahibi",
  VISITOR: "Ziyaretçi",
};

export const EVENT_STATUS = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const EVENT_STATUS_LABEL: Record<string, string> = { DRAFT: "Taslak", PUBLISHED: "Yayında", ARCHIVED: "Arşiv" };

export const CATEGORIES = ["PROGRAMMER", "DESIGNER"] as const;
export const CATEGORY_LABEL: Record<string, string> = { PROGRAMMER: "Programcı", DESIGNER: "Tasarımcı" };

export const APP_STATUS = ["SUBMITTED", "ACCEPTED", "WAITLIST", "REJECTED", "WITHDRAWN"] as const;
export const APP_STATUS_LABEL: Record<string, string> = {
  SUBMITTED: "Değerlendirmede",
  ACCEPTED: "Kabul (Asil)",
  WAITLIST: "Yedek",
  REJECTED: "Reddedildi",
  WITHDRAWN: "Geri çekildi",
};

export const INVITE_STATUS_LABEL: Record<string, string> = {
  PENDING: "Onay bekliyor",
  CONFIRMED: "Katılım onaylandı",
  DECLINED: "Reddetti",
  EXPIRED: "Süresi doldu",
};

export const ATTENDANCE_STATUS = ["PRESENT", "LATE", "EXCUSED", "ABSENT"] as const;
export const ATTENDANCE_LABEL: Record<string, string> = {
  PRESENT: "Katıldı",
  LATE: "Geç katıldı",
  EXCUSED: "Mazeretli",
  ABSENT: "Mazeretsiz",
};

export const PAYOUT_STATUS_LABEL: Record<string, string> = { PENDING: "Ödeme bekliyor", APPROVED: "Onaylandı", PAID: "Ödendi" };
export const MATERIAL_TYPES = ["NOTE", "SLIDE", "PDF", "CODE", "VIDEO", "LINK"] as const;
export const MATERIAL_LABEL: Record<string, string> = { NOTE: "Not", SLIDE: "Sunum", PDF: "PDF", CODE: "Kaynak kod", VIDEO: "Video", LINK: "Bağlantı" };
export const CERT_TYPE_LABEL: Record<string, string> = {
  PARTICIPANT: "Katılım Belgesi",
  INSTRUCTOR: "Eğitmen Teşekkür Belgesi",
  ASSISTANT: "Yardımcı Eğitmen Teşekkür Belgesi",
  JURY: "Jüri Teşekkür Belgesi",
  AWARD: "Ödül Belgesi",
};

export const MAX_TRANSCRIPT_BYTES = 10 * 1024 * 1024;
export const SESSION_DAYS = 7;
