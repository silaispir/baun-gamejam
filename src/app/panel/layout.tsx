import Link from "next/link";
import { Bell, ExternalLink, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { isAdmin } from "@/lib/authz";
import { db } from "@/lib/db";
import { PanelShell, type NavGroup, type EventMenu } from "@/components/layout/PanelShell";
import { ThemeToggle } from "@/components/ui/client";
import { Avatar } from "@/components/ui";
import { EVENT_SECTIONS } from "@/lib/nav";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { ROLE_LABEL } from "@/lib/constants";
import { istanbulHour } from "@/components/scene/campus-draw";
import { logoutAction } from "@/server/auth-actions";

const DATES = { id: true, name: true, status: true, applicationStart: true, applicationEnd: true, trainingStart: true, trainingEnd: true, jamStart: true, jamEnd: true, resultsAt: true } as const;

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const admin = isAdmin(user);
  const eventIds = [...new Set(user.eventRoles.map((r) => r.eventId))];
  const [events, unread] = await Promise.all([
    admin
      ? db.event.findMany({ where: { status: { not: "ARCHIVED" } }, orderBy: { jamStart: "desc" }, take: 8, select: DATES })
      : db.event.findMany({ where: { id: { in: eventIds } }, orderBy: { jamStart: "desc" }, select: DATES }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);

  const groups: NavGroup[] = [
    { title: "Genel", items: [
      { href: "/panel", label: "Ana sayfa", icon: "Home", exact: true },
      { href: "/panel/basvurularim", label: "Başvurularım", icon: "FileText" },
      { href: "/panel/bildirimler", label: "Bildirimler", icon: "Bell", badge: unread },
      { href: "/panel/hesap", label: "Hesabım", icon: "User" },
    ] },
  ];
  if (events.length) groups.push({ title: "Etkinliklerim", items: events.map((e) => ({ href: `/panel/e/${e.id}`, label: e.name, icon: "CalendarDays" })) });
  if (admin) groups.push({ title: "Sistem yönetimi", items: [
    { href: "/panel/admin/etkinlikler", label: "Etkinlikler", icon: "CalendarDays" },
    { href: "/panel/admin/kullanicilar", label: "Kullanıcılar", icon: "UserCog" },
    { href: "/panel/admin/fakulteler", label: "Fakülte / bölüm", icon: "Building2" },
    { href: "/panel/admin/eposta", label: "E-posta kuyruğu", icon: "Mail" },
    { href: "/panel/admin/denetim", label: "Denetim kayıtları", icon: "ScrollText" },
    { href: "/panel/admin/saklama", label: "Veri saklama", icon: "ShieldCheck" },
  ] });

  const pick = ({ key, label, icon, group }: (typeof EVENT_SECTIONS)[number]) => ({ key, label, icon, group });
  const eventMenus: Record<string, EventMenu> = {};
  for (const e of events) {
    const roles = user.eventRoles.filter((r) => r.eventId === e.id).map((r) => r.role);
    eventMenus[e.id] = {
      name: e.name,
      phase: PHASE_LABEL[eventPhase(e)],
      sections: EVENT_SECTIONS.filter((s) => admin || s.roles.some((r) => roles.includes(r))).map(pick),
    };
  }
  const allSections = admin ? EVENT_SECTIONS.map(pick) : [];

  const roleText = admin ? ROLE_LABEL.ADMIN : [...new Set(user.eventRoles.map((r) => ROLE_LABEL[r.role] ?? r.role))].slice(0, 2).join(", ") || "Kullanıcı";

  const actions = (
    <>
      <Link href="/" className="btn-ghost btn-sm hidden sm:inline-flex">Siteye dön <ExternalLink className="h-3.5 w-3.5" aria-hidden /></Link>
      <ThemeToggle />
      <Link href="/panel/bildirimler" className="btn-ghost relative h-9 w-9 !p-0" aria-label={`Bildirimler (${unread} okunmamış)`}>
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center bg-lamp px-1 text-[13px] font-bold text-night">{unread > 9 ? "9+" : unread}</span>}
      </Link>
    </>
  );

  const userCard = (
    <div className="flex items-center gap-2.5">
      <Link href="/panel/hesap" className="flex min-w-0 flex-1 items-center gap-2.5 p-1 hover:bg-white/[0.05]">
        <Avatar name={user.name} src={user.avatarUrl} size={32} />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[14.5px] font-semibold text-white">{user.name}</span>
          <span className="block truncate text-[13px] text-[#aab5de]">{roleText}</span>
        </span>
      </Link>
      <form action={logoutAction}>
        <button className="grid h-8 w-8 place-items-center text-[#aab5de] hover:bg-white/[0.06] hover:text-white" aria-label="Çıkış yap" title="Çıkış yap"><LogOut className="h-4 w-4" /></button>
      </form>
    </div>
  );

  return (
    <PanelShell groups={groups} eventMenus={eventMenus} allSections={allSections} actions={actions} userCard={userCard} hour={istanbulHour(new Date())}>
      {children}
    </PanelShell>
  );
}
