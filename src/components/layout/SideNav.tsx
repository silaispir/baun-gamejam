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
    <nav aria-label="Panel menüsü" className="space-y-7">
      {header}
      {groups.map((g) => (
        <div key={g.title}>
          <div className="eyebrow mb-2 truncate px-3 !text-[10px]">{g.title}</div>
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const active = isActive(i.href, i.exact);
              return (
                <li key={i.href}>
                  <Link href={i.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
                    className={clsx("relative flex items-center gap-2.5 rounded-md px-3 py-[7px] text-[13.5px] transition-colors [&_svg]:h-4 [&_svg]:w-4", active ? "bg-surface font-medium text-fg shadow-card ring-1 ring-border before:absolute before:-left-3 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-accent" : "text-muted hover:bg-surface/70 hover:text-fg")}>
                    <Icon name={i.icon} />
                    <span className="truncate">{i.label}</span>
                    {!!i.badge && <span className="ml-auto rounded bg-accent px-1.5 font-mono text-[10px] font-semibold text-white">{i.badge}</span>}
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
      <button className="btn-ink btn-sm fixed bottom-4 right-4 z-50 shadow-pop lg:hidden" onClick={() => setOpen(true)} aria-label="Menüyü aç"><Menu className="h-4 w-4" /> Menü</button>
      <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[248px] shrink-0 overflow-y-auto border-r border-border bg-surface-2/40 px-3 py-6 lg:block">{nav}</aside>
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
