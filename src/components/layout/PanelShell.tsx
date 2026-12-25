"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, ChevronsUpDown, Check, LayoutGrid, Menu, X } from "lucide-react";
import { clsx } from "clsx";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { CampusStrip } from "@/components/scene/Campus";

export type NavItem = { href: string; label: string; icon: string; badge?: number; exact?: boolean };
export type NavGroup = { title: string; items: NavItem[] };
export type EventMenu = { name: string; phase: string; sections: { key: string; label: string; icon: string; group: string }[] };

type Props = {
  groups: NavGroup[];
  eventMenus: Record<string, EventMenu>;
  allSections: EventMenu["sections"];
  actions: ReactNode;
  userCard: ReactNode;
  /** İstanbul saati (0–24): yan menüdeki kampüsün gündüzü/gecesi */
  hour: number;
  children: ReactNode;
};

/** Panel iskeleti: koyu yan menü (md+), mobilde çekmece; üst çubukta konum (breadcrumb) ve işlemler. */
export function PanelShell({ groups: baseGroups, eventMenus, allSections, actions, userCard, hour, children }: Props) {
  const path = usePathname();
  const eventId = path.match(/^\/panel\/e\/([^/]+)/)?.[1];
  const menu = eventId ? eventMenus[eventId] ?? (allSections.length ? { name: "Etkinlik", phase: "", sections: allSections } : undefined) : undefined;

  let groups: NavGroup[] = eventId ? baseGroups.filter((g) => g.title !== "Etkinliklerim") : baseGroups;
  if (eventId && menu) {
    const byGroup = new Map<string, NavItem[]>();
    for (const s of menu.sections) {
      const arr = byGroup.get(s.group) ?? [];
      arr.push({ href: `/panel/e/${eventId}${s.key ? "/" + s.key : ""}`, label: s.label, icon: s.icon, exact: !s.key });
      byGroup.set(s.group, arr);
    }
    groups = [...[...byGroup.entries()].map(([title, items]) => ({ title, items })), ...groups];
  }

  const isActive = (href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + "/"));
  const current = groups.flatMap((g) => g.items).filter((i) => isActive(i.href, i.exact)).sort((a, b) => b.href.length - a.href.length)[0];

  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [path]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const events = Object.entries(eventMenus);
  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center px-4 text-white"><Logo href="/panel" /></div>
      <div className="px-3 pt-1">
        <WorkspaceSwitcher current={eventId && menu ? { id: eventId, name: menu.name, phase: menu.phase } : null} events={events.map(([id, m]) => ({ id, name: m.name, phase: m.phase }))} />
      </div>
      <nav aria-label="Panel menüsü" className="sidebar-scroll flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {groups.map((g) => <NavSection key={g.title} group={g} isActive={isActive} />)}
      </nav>
      <CampusStrip hour={hour} px={2} className="h-[96px] shrink-0 [@media(max-height:700px)]:hidden" />
      <div className="shrink-0 p-3">{userCard}</div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg">
      <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 panel-side md:block">{sidebar}</aside>

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Panel menüsü">
          <div className="fade-in absolute inset-0 bg-night/70" onClick={() => setDrawer(false)} />
          <div className="drawer-in absolute inset-y-0 left-0 w-[284px] max-w-[85vw] panel-side shadow-pop">
            <button className="absolute right-3 top-3.5 z-10 grid h-8 w-8 place-items-center text-[#cfd8f5] hover:bg-white/10 hover:text-white" onClick={() => setDrawer(false)} aria-label="Menüyü kapat" autoFocus><X className="h-4 w-4" /></button>
            {sidebar}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b-2 border-border bg-surface px-4 sm:px-6">
          <button className="-ml-1 grid h-9 w-9 place-items-center border border-border text-fg hover:bg-surface-2 md:hidden" onClick={() => setDrawer(true)} aria-label="Menüyü aç" aria-expanded={drawer}><Menu className="h-4 w-4" /></button>
          <nav aria-label="Konum" className="flex min-w-0 items-center gap-1.5 text-[14.5px]">
            <Link href="/panel" className="hidden text-muted hover:text-fg sm:inline">Panel</Link>
            {menu && <><ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted/60 sm:block" aria-hidden /><Link href={`/panel/e/${eventId}`} className="hidden max-w-[220px] truncate text-muted hover:text-fg lg:inline">{menu.name}</Link></>}
            {current && current.href !== "/panel" && <><ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted/60 lg:block" aria-hidden /><span className="truncate font-medium text-fg">{current.label}</span></>}
            {(!current || current.href === "/panel") && <span className="truncate font-medium text-fg sm:hidden">Panel</span>}
          </nav>
          <div className="ml-auto flex items-center gap-1">{actions}</div>
        </header>
        <main id="main" className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-[1200px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

function NavSection({ group, isActive }: { group: NavGroup; isActive: (h: string, e?: boolean) => boolean }) {
  const hasActive = group.items.some((i) => isActive(i.href, i.exact));
  const [open, setOpen] = useState(true);
  useEffect(() => { if (hasActive) setOpen(true); }, [hasActive]);
  return (
    <div className="pb-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex w-full items-center justify-between px-2.5 py-1.5 text-[13px] font-medium text-[#9aa6d6] hover:text-white">
        <span className="truncate">{group.title}</span>
        <ChevronDown className={clsx("h-3 w-3 shrink-0 transition-transform", !open && "-rotate-90")} aria-hidden />
      </button>
      {open && (
        <ul className="nav-list mt-0.5 space-y-px">
          {group.items.map((i) => {
            const active = isActive(i.href, i.exact);
            return (
              <li key={i.href}>
                <Link href={i.href} aria-current={active ? "page" : undefined}
                  className={clsx("nav-item flex items-center gap-2.5 px-2.5 py-[7px] text-[14.5px]", !active && "text-[#dbe2fa] hover:bg-white/10 hover:text-white")}>
                  <Icon name={i.icon} className={clsx("h-4 w-4 shrink-0", !active && "text-[#9aa6d6]")} />
                  <span className="truncate">{i.label}</span>
                  {!!i.badge && <span className={clsx("ml-auto px-1.5 text-[12.5px] font-semibold tabular-nums", active ? "bg-night text-white" : "bg-lamp text-night")}>{i.badge}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

type WS = { id: string; name: string; phase: string };
function WorkspaceSwitcher({ current, events }: { current: WS | null; events: WS[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        className="flex w-full items-center gap-2.5 bg-[#333d78] px-2.5 py-2 text-left hover:bg-[#3e498c]">
        <span className="grid h-8 w-8 shrink-0 place-items-center bg-lamp text-night">
          {current ? <span className="font-display text-[26px] leading-none">{current.name.charAt(0)}</span> : <LayoutGrid className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-medium text-white">{current ? current.name : "Genel çalışma alanı"}</span>
          <span className="block truncate text-[13px] r text-[#aab5de]">{current ? current.phase || "Etkinlik" : `${events.length} etkinlik`}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#aab5de]" aria-hidden />
      </button>
      {open && (
        <div role="listbox" className="pop-in absolute inset-x-0 top-full z-20 mt-1.5 max-h-80 overflow-y-auto bg-[#333d78] p-1 shadow-pop">
          <Link href="/panel" role="option" aria-selected={!current} onClick={() => setOpen(false)} className="flex items-center gap-2 px-2.5 py-2 text-[13px] text-[#dbe2fa] hover:bg-white/[0.06] hover:text-white">
            <LayoutGrid className="h-4 w-4 text-[#aab5de]" /> Genel çalışma alanı {!current && <Check className="ml-auto h-3.5 w-3.5" />}
          </Link>
          {events.length > 0 && <div className="px-2.5 pb-1 pt-2 text-[13px] text-[#aab5de]">Etkinlikler</div>}
          {events.map((e) => (
            <Link key={e.id} href={`/panel/e/${e.id}`} role="option" aria-selected={current?.id === e.id} onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-2.5 py-2 text-[13px] text-[#dbe2fa] hover:bg-white/[0.06] hover:text-white">
              <span className="min-w-0 flex-1"><span className="block truncate">{e.name}</span><span className="block text-[13px] r text-[#aab5de]">{e.phase}</span></span>
              {current?.id === e.id && <Check className="h-3.5 w-3.5 shrink-0" />}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
