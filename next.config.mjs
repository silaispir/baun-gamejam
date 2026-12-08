/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];
export default {
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "105mb" } },
  async headers() {
    // /play/* (izole HTML5 oyunlar) farklı origin'den iframe'lenir: X-Frame-Options yerine kendi CSP'sini kullanır
    return [
      { source: "/((?!play/).*)", headers: securityHeaders },
      { source: "/play/:path*", headers: securityHeaders.filter((h) => h.key !== "X-Frame-Options") },
    ];
  },
};
