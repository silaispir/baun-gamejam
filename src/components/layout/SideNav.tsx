"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { clsx } from "clsx";
import { Icon } from "./Icon";

export type NavGroup = { title: string; items: { href: string; label: string; icon: string; badge?: number; exact?: boolean }[] };

export type EventMenu = { name: string; sections: { key: string; label: string; icon: string; group: string }[] };

export function SideNav({ groups: baseGroups, header, eventMenus = {}, allSections = [] }: {
  groups: NavGroup[]; header?: React.ReactNode; eventMenus?: Record<string, EventMenu>; allSections?: EventMenu["sections"];
}) {
  const path = usePathname();
  const m = path.match(/^\/panel\/e\/([^/]+)/);
  let groups = baseGroups;
  if (m) {
    const id = m[1]!;
    const menu = eventMenus[id] ?? (allSections.length ? { name: "Etkinlik", sections: allSections } : null);
    if (menu) {
      const byGroup = new Map<string, NavGroup["items"]>();
      for (const s of menu.sections) {
        const arr = byGroup.get(s.group) ?? [];
        arr.push({ href: `/panel/e/${id}${s.key ? "/" + s.key : ""}`, label: s.label, icon: s.icon, exact: !s.key });
        byGroup.set(s.group, arr);
      }
      groups = [
        baseGroups[0]!,
        ...[...byGroup.entries()].map(([title, items], i) => ({ title: i === 0 ? `${menu.name}` : title, items })),
        ...baseGroups.slice(1).filter((g) => g.title !== "Etkinliklerim"),
      ];
    }
  }
  const [open, setOpen] = useState(false);
  const isActive = (href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + "/"));
  const nav = (
    <nav aria-label="Panel menüsü" className="space-y-6">
      {header}
      {groups.map((g) => (
        <div key={g.title}>
          <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted/80">{g.title}</div>
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const active = isActive(i.href, i.exact);
              return (
                <li key={i.href}>
                  <Link href={i.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
                    className={clsx("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition", active ? "bg-brand/12 font-semibold text-brand" : "text-muted hover:bg-surface-2 hover:text-fg")}>
                    <Icon name={i.icon} />
                    <span className="truncate">{i.label}</span>
                    {!!i.badge && <span className="ml-auto rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">{i.badge}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
  return (
    <>
      <button className="btn-secondary btn-sm fixed bottom-4 right-4 z-50 shadow-lg lg:hidden" onClick={() => setOpen(true)} aria-label="Menüyü aç"><Menu className="h-4 w-4" /> Menü</button>
      <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-border px-3 py-6 lg:block">{nav}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-surface px-3 py-6 shadow-2xl">
            <button className="btn-ghost btn-sm mb-4" onClick={() => setOpen(false)} aria-label="Menüyü kapat"><X className="h-4 w-4" /> Kapat</button>
            {nav}
          </div>
        </div>
      )}
    </>
  );
}
