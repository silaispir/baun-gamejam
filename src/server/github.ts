import "server-only";
import { db } from "@/lib/db";

/** GitHub herkese açık profil özeti. Kesintilerde hata yutulur; sistem çalışmaya devam eder. */
export type GithubSummary = {
  login: string;
  name: string | null;
  profileUrl: string;
  publicRepos: number;
  followers: number;
  languages: { name: string; count: number }[];
  lastActivity: string | null;
  fetchedAt: string;
};

export type GithubResult = { summary: GithubSummary | null; stale: boolean; unavailable: boolean };

const TTL_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 5000;

export function githubLogin(url: string | null | undefined): string | null {
  const m = /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\/?$/.exec((url ?? "").trim());
  return m ? m[1]! : null;
}

async function gh(path: string): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "baun-gamejam-platform", "X-GitHub-Api-Version": "2022-11-28" };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com${path}`, { headers, signal: ctl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`github ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

type GhUser = { login?: string; name?: string | null; html_url?: string; public_repos?: number; followers?: number; updated_at?: string };
type GhRepo = { language?: string | null; fork?: boolean; pushed_at?: string | null };

/** Ağdan özet çeker. Başarısızlıkta null döner (fırlatmaz). */
export async function fetchGithubSummary(login: string): Promise<GithubSummary | null> {
  try {
    const [u, r] = await Promise.all([
      gh(`/users/${encodeURIComponent(login)}`) as Promise<GhUser>,
      gh(`/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed`) as Promise<GhRepo[]>,
    ]);
    const repos = Array.isArray(r) ? r : [];
    const langs = new Map<string, number>();
    let last: string | null = null;
    for (const repo of repos) {
      if (repo.language && !repo.fork) langs.set(repo.language, (langs.get(repo.language) ?? 0) + 1);
      if (repo.pushed_at && (!last || repo.pushed_at > last)) last = repo.pushed_at;
    }
    return {
      login: String(u.login ?? login),
      name: u.name ?? null,
      profileUrl: `https://github.com/${encodeURIComponent(login)}`,
      publicRepos: Number(u.public_repos ?? repos.length),
      followers: Number(u.followers ?? 0),
      languages: [...langs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, count]) => ({ name, count })),
      lastActivity: last ?? u.updated_at ?? null,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function parseCached(raw: string | null): GithubSummary | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as GithubSummary;
    return j && typeof j.login === "string" && typeof j.fetchedAt === "string" ? j : null;
  } catch {
    return null;
  }
}

/** Önbellekten (24 sa) ya da GitHub'dan özet verir; `force` ile yeniler. */
export async function getGithubSummary(app: { id: string; github: string | null; githubSummary: string | null }, force = false): Promise<GithubResult> {
  const login = githubLogin(app.github);
  if (!login) return { summary: null, stale: false, unavailable: false };
  const cached = parseCached(app.githubSummary);
  const fresh = cached && cached.login.toLowerCase() === login.toLowerCase() && Date.now() - new Date(cached.fetchedAt).getTime() < TTL_MS;
  if (fresh && !force) return { summary: cached, stale: false, unavailable: false };
  const s = await fetchGithubSummary(login);
  if (s) {
    await db.application.update({ where: { id: app.id }, data: { githubSummary: JSON.stringify(s) } }).catch(() => {});
    return { summary: s, stale: false, unavailable: false };
  }
  return { summary: cached, stale: !!cached, unavailable: true };
}
