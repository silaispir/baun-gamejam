/**
 * Uygulamanın dışarıdan erişilen kök adresi (e-posta bağlantıları, yoklama QR'ı).
 * Öncelik: APP_URL → Render'ın otomatik verdiği RENDER_EXTERNAL_URL → yerel geliştirme.
 */
export const appUrl = () => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");
