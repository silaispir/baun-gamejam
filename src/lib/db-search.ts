/**
 * Büyük/küçük harf duyarsız metin araması. SQLite'ta LIKE zaten ASCII için duyarsızdır;
 * PostgreSQL'de Prisma `mode: "insensitive"` ister (ILIKE). Sağlayıcı DATABASE_URL'den anlaşılır.
 */
const isPostgres = () => /^postgres(ql)?:/.test(process.env.DATABASE_URL ?? "");
export const ci = (q: string) => (isPostgres() ? { contains: q, mode: "insensitive" } : { contains: q }) as { contains: string };
