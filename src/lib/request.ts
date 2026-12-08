import { headers } from "next/headers";
import { sha256 } from "./crypto";

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}
/** IP'yi asla ham saklamayız — loglarda kişisel veri olmaması için hash'lenir. */
export async function ipHash() {
  return sha256((await clientIp()) + (process.env.SESSION_SECRET ?? "")).slice(0, 32);
}
