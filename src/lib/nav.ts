import type { EventRoleName } from "./constants";

/**
 * Etkinlik çalışma alanı bölümleri. Her bölüm /panel/e/[eventId]/[key] altında bir sayfadır.
 * Menü yalnızca kullanıcının rolüne uygun bölümleri gösterir; SAYFALAR AYRICA sunucu tarafında yetki kontrolü yapar.
 */
export type NavSection = { key: string; label: string; icon: string; roles: EventRoleName[]; group: string };

const ALL: EventRoleName[] = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"];

/** Menü grupları PDF'teki süreç sırasını izler: başvuru → kamp → jam → kapanış → ayarlar. */
export const EVENT_SECTIONS: NavSection[] = [
  { key: "", label: "Genel bakış", icon: "LayoutDashboard", roles: ALL, group: "Etkinlik" },
  { key: "duyurular", label: "Duyurular", icon: "Megaphone", roles: ALL, group: "Etkinlik" },
  { key: "medya", label: "Medya", icon: "Images", roles: ALL, group: "Etkinlik" },

  { key: "basvurular", label: "Başvurular", icon: "Inbox", roles: ["ORGANIZER"], group: "Başvuru ve seçim" },
  { key: "secim", label: "Seçim ve kabul", icon: "ListChecks", roles: ["ORGANIZER"], group: "Başvuru ve seçim" },

  { key: "egitimler", label: "Eğitimler", icon: "GraduationCap", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "PARTICIPANT"], group: "Eğitim kampı" },
  { key: "yoklama", label: "Yoklama", icon: "QrCode", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"], group: "Eğitim kampı" },
  { key: "yoklamam", label: "Devam durumum", icon: "CalendarCheck", roles: ["PARTICIPANT"], group: "Eğitim kampı" },
  { key: "yaratici", label: "Yaratıcı girdiler", icon: "Palette", roles: ["PARTICIPANT"], group: "Eğitim kampı" },
  { key: "ucretler", label: "Eğitmen ücretleri", icon: "Banknote", roles: ["ORGANIZER"], group: "Eğitim kampı" },
  { key: "hakedis", label: "Hakedişlerim", icon: "Wallet", roles: ["INSTRUCTOR", "ASSISTANT"], group: "Eğitim kampı" },

  { key: "takimlar", label: "Takım oluşturma", icon: "Shuffle", roles: ["ORGANIZER"], group: "Game Jam" },
  { key: "jam", label: "Jam yönetimi", icon: "Timer", roles: ["ORGANIZER"], group: "Game Jam" },
  { key: "takim", label: "Takımım", icon: "Users", roles: ["PARTICIPANT"], group: "Game Jam" },
  { key: "oyun", label: "Oyun teslimi", icon: "Gamepad2", roles: ["PARTICIPANT"], group: "Game Jam" },
  { key: "destek", label: "Destek talepleri", icon: "LifeBuoy", roles: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"], group: "Game Jam" },
  { key: "juri", label: "Jüri değerlendirme", icon: "Gavel", roles: ["JURY"], group: "Game Jam" },
  { key: "juri-yonetim", label: "Jüri ve sonuçlar", icon: "Trophy", roles: ["ORGANIZER"], group: "Game Jam" },

  { key: "sertifikalar", label: "Belge yönetimi", icon: "FileBadge", roles: ["ORGANIZER"], group: "Kapanış" },
  { key: "sertifikalarim", label: "Belgelerim", icon: "Award", roles: ALL, group: "Kapanış" },
  { key: "butce", label: "Bütçe ve kaynak", icon: "PiggyBank", roles: ["ORGANIZER"], group: "Kapanış" },
  { key: "raporlar", label: "Raporlar", icon: "BarChart3", roles: ["ORGANIZER"], group: "Kapanış" },

  { key: "ayarlar", label: "Etkinlik ayarları", icon: "Settings", roles: ["ORGANIZER"], group: "Yapılandırma" },
  { key: "tema", label: "Görsel tema", icon: "Brush", roles: ["ORGANIZER"], group: "Yapılandırma" },
  { key: "roller", label: "Ekip ve roller", icon: "ShieldCheck", roles: ["ORGANIZER"], group: "Yapılandırma" },
];
