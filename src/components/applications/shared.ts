/** Sabit isteğe bağlı başvuru alanları: FormField (aynı key) ile zorunlu yapılabilir. */
export const FIXED_OPTIONAL_FIELDS = [
  { key: "github", label: "GitHub profili", hint: "https://github.com/kullanici" },
  { key: "portfolio", label: "Portfolyo bağlantısı", hint: "Web sitesi, itch.io, Behance vb." },
  { key: "experience", label: "Deneyim", hint: "Önceki projeler, oyunlar, stajlar" },
  { key: "tools", label: "Bildiğin teknoloji / araçlar", hint: "Unity, Godot, Blender, Figma…" },
  { key: "motivation", label: "Motivasyon", hint: "Neden katılmak istiyorsun?" },
] as const;
export const FIXED_KEYS: string[] = FIXED_OPTIONAL_FIELDS.map((f) => f.key);
export const RESERVED_KEYS = [...FIXED_KEYS, "fullName", "studentNo", "phone", "email", "facultyId", "departmentId", "classYear", "gpa", "category", "transcript"];

export const FIELD_TYPE_LABEL: Record<string, string> = { text: "Kısa metin", textarea: "Uzun metin", url: "Bağlantı (URL)", select: "Seçim listesi" };

export function parseOptions(raw: string | null | undefined): string[] {
  try {
    const j = JSON.parse(raw ?? "[]");
    return Array.isArray(j) ? j.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function parseExtra(raw: string | null | undefined): Record<string, string> {
  try {
    const j = JSON.parse(raw ?? "{}");
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Transkript önizlemesi (başvuru formunda dosya seçilince gösterilir). */
export type TranscriptPreview = {
  fullName: string; studentNo: string; faculty: string; program: string; classYear: number; semester: number | null;
  gpa: number; credits: number | null; statusText: string; issuedAt: string | null; courseCount: number;
  progAvg: number | null; progCourses: string[];
};
