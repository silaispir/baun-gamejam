import "server-only";
import { db } from "@/lib/db";

export const PAYOUT_CATEGORY = "Eğitmen ücretleri (otomatik)";
export const EXPENSE_CATEGORIES = ["Ekipman", "Yemek/İkram", "Ulaşım", "Ödül", "Basım", "Konaklama", "Pazarlama", "Diğer"];
export const INCOME_CATEGORIES = ["Sponsor", "Üniversite desteği", "Bağış", "Diğer"];

/** Bütçe özeti. Eğitmen ücretleri Payout tablosundan hesaplanır (PENDING+APPROVED+PAID); BudgetItem'a kopyalanmaz. */
export async function budgetSummary(eventId: string) {
  const [items, payouts, meals] = await Promise.all([
    db.budgetItem.findMany({ where: { eventId }, orderBy: { date: "desc" } }),
    db.payout.groupBy({ by: ["status"], where: { session: { eventId } }, _sum: { amount: true }, _count: { _all: true } }),
    db.mealPlan.aggregate({ where: { eventId }, _sum: { cost: true } }),
  ]);
  const income = items.filter((i) => i.type === "INCOME").reduce((s, i) => s + i.amount, 0);
  const manualExpense = items.filter((i) => i.type === "EXPENSE").reduce((s, i) => s + i.amount, 0);
  const payoutTotal = payouts.reduce((s, p) => s + (p._sum.amount ?? 0), 0);
  const payoutBy: Record<string, number> = {};
  for (const p of payouts) payoutBy[p.status] = p._sum.amount ?? 0;
  const byCat = new Map<string, number>();
  for (const i of items) if (i.type === "EXPENSE") byCat.set(i.category, (byCat.get(i.category) ?? 0) + i.amount);
  if (payoutTotal > 0) byCat.set(PAYOUT_CATEGORY, payoutTotal);
  const expenseByCategory = [...byCat.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const expense = manualExpense + payoutTotal;
  return { items, income, manualExpense, payoutTotal, payoutBy, expense, balance: income - expense, expenseByCategory, plannedMeals: meals._sum.cost ?? 0 };
}

const money = (k: number) => (k / 100).toFixed(2).replace(".", ",");

/** Maliyet raporu CSV satırları (öğrenci no/telefon yok). */
export async function budgetCsvRows(eventId: string) {
  const s = await budgetSummary(eventId);
  const rows: Record<string, unknown>[] = s.items
    .slice().sort((a, b) => a.date.getTime() - b.date.getTime())
    .map((i) => ({ tur: i.type === "INCOME" ? "Gelir" : "Gider", kategori: i.category, aciklama: i.description, tutar: money(i.amount), tarih: i.date.toISOString().slice(0, 10) }));
  if (s.payoutTotal > 0) rows.push({ tur: "Gider", kategori: PAYOUT_CATEGORY, aciklama: "Eğitmen/yardımcı hakedişleri (bekleyen + onaylı + ödenen)", tutar: money(s.payoutTotal), tarih: "" });
  rows.push({ tur: "TOPLAM", kategori: "Gelir", aciklama: "", tutar: money(s.income), tarih: "" });
  rows.push({ tur: "TOPLAM", kategori: "Gider", aciklama: "", tutar: money(s.expense), tarih: "" });
  rows.push({ tur: "TOPLAM", kategori: "Bakiye", aciklama: "", tutar: money(s.balance), tarih: "" });
  return rows;
}
export const BUDGET_CSV_COLUMNS = [
  { key: "tur", label: "Tür" }, { key: "kategori", label: "Kategori" }, { key: "aciklama", label: "Açıklama" }, { key: "tutar", label: "Tutar (TL)" }, { key: "tarih", label: "Tarih" },
];
