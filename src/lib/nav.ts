import type { EventRoleName } from "./constants";

/**
 * Etkinlik çalışma alanı bölümleri. Her bölüm /panel/e/[eventId]/[key] altında bir sayfadır.
 * Menü yalnızca kullanıcının rolüne uygun bölümleri gösterir; SAYFALAR AYRICA sunucu tarafında yetki kontrolü yapar.
 */
export type NavSection = { key: string; label: string; icon: string; roles: EventRoleName[]; group: string };

export const EVENT_SECTIONS: NavSection[] = [
  { key: "", label: "Genel bakış", icon: "LayoutDashboard", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"], group: "Etkinlik" },
  { key: "duyurular", label: "Duyurular", icon: "Megaphone", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"], group: "Etkinlik" },
  { key: "medya", label: "Medya", icon: "Images", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"], group: "Etkinlik" },

  { key: "egitimler", label: "Eğitimler", icon: "GraduationCap", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "PARTICIPANT"], group: "Kamp" },
  { key: "yoklamam", label: "Devam durumum", icon: "CalendarCheck", roles: ["PARTICIPANT"], group: "Kamp" },
  { key: "yaratici", label: "Yaratıcı girdiler", icon: "Palette", roles: ["PARTICIPANT"], group: "Kamp" },
  { key: "hakedis", label: "Hakedişlerim", icon: "Wallet", roles: ["INSTRUCTOR", "ASSISTANT"], group: "Kamp" },

  { key: "takim", label: "Takımım", icon: "Users", roles: ["PARTICIPANT"], group: "Game Jam" },
  { key: "oyun", label: "Oyun teslimi", icon: "Gamepad2", roles: ["PARTICIPANT"], group: "Game Jam" },
  { key: "destek", label: "Destek talepleri", icon: "LifeBuoy", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"], group: "Game Jam" },
  { key: "juri", label: "Jüri değerlendirme", icon: "Gavel", roles: ["JURY"], group: "Game Jam" },
  { key: "sertifikalarim", label: "Belgelerim", icon: "Award", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"], group: "Game Jam" },

  { key: "ayarlar", label: "Etkinlik ayarları", icon: "Settings", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "tema", label: "Görsel tema", icon: "Brush", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "roller", label: "Ekip ve roller", icon: "ShieldCheck", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "basvurular", label: "Başvurular", icon: "Inbox", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "secim", label: "Seçim ve kabul", icon: "ListChecks", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "ucretler", label: "Eğitmen ücretleri", icon: "Banknote", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "yoklama", label: "Yoklama yönetimi", icon: "QrCode", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"], group: "Yönetim" },
  { key: "takimlar", label: "Takım oluşturma", icon: "Shuffle", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "jam", label: "Jam yönetimi", icon: "Timer", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "juri-yonetim", label: "Jüri ve sonuçlar", icon: "Trophy", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "sertifikalar", label: "Belge yönetimi", icon: "FileBadge", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "butce", label: "Bütçe ve kaynak", icon: "PiggyBank", roles: ["ORGANIZER"], group: "Yönetim" },
  { key: "raporlar", label: "Raporlar", icon: "BarChart3", roles: ["ORGANIZER"], group: "Yönetim" },
];
