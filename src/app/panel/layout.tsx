import { requireUser } from "@/lib/auth";
import { isAdmin } from "@/lib/authz";
import { db } from "@/lib/db";
import { PanelHeader } from "@/components/layout/PanelHeader";
import { SideNav, type NavGroup, type EventMenu } from "@/components/layout/SideNav";
import { EVENT_SECTIONS } from "@/lib/nav";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const eventIds = [...new Set(user.eventRoles.map((r) => r.eventId))];
  const events = isAdmin(user)
    ? await db.event.findMany({ where: { status: { not: "ARCHIVED" } }, orderBy: { jamStart: "desc" }, take: 8, select: { id: true, name: true } })
    : await db.event.findMany({ where: { id: { in: eventIds } }, orderBy: { jamStart: "desc" }, select: { id: true, name: true } });

  const groups: NavGroup[] = [
    { title: "Genel", items: [
      { href: "/panel", label: "Ana sayfa", icon: "Home", exact: true },
      { href: "/panel/basvurularim", label: "Başvurularım", icon: "FileText" },
      { href: "/panel/bildirimler", label: "Bildirimler", icon: "Bell" },
      { href: "/panel/hesap", label: "Hesabım", icon: "User" },
    ] },
  ];
  if (events.length) groups.push({ title: "Etkinliklerim", items: events.map((e) => ({ href: `/panel/e/${e.id}`, label: e.name, icon: "CalendarDays" })) });
  if (isAdmin(user)) groups.push({ title: "Sistem yönetimi", items: [
    { href: "/panel/admin/etkinlikler", label: "Etkinlikler", icon: "CalendarDays" },
    { href: "/panel/admin/kullanicilar", label: "Kullanıcılar", icon: "UserCog" },
    { href: "/panel/admin/fakulteler", label: "Fakülte / bölüm", icon: "Building2" },
    { href: "/panel/admin/eposta", label: "E-posta kuyruğu", icon: "Mail" },
    { href: "/panel/admin/denetim", label: "Denetim kayıtları", icon: "ScrollText" },
  ] });

  const eventMenus: Record<string, EventMenu> = {};
  for (const e of events) {
    const roles = user.eventRoles.filter((r) => r.eventId === e.id).map((r) => r.role);
    eventMenus[e.id] = {
      name: e.name,
      sections: EVENT_SECTIONS.filter((s) => isAdmin(user) || s.roles.some((r) => roles.includes(r))).map(({ key, label, icon, group }) => ({ key, label, icon, group })),
    };
  }
  const allSections = isAdmin(user) ? EVENT_SECTIONS.map(({ key, label, icon, group }) => ({ key, label, icon, group })) : [];

  return (
    <>
      <PanelHeader user={user} />
      <div className="flex">
        <SideNav groups={groups} eventMenus={eventMenus} allSections={allSections} />
        <main id="main" className="min-w-0 flex-1 px-4 py-8 sm:px-10 sm:py-10"><div className="mx-auto max-w-[1280px]">{children}</div></main>
      </div>
    </>
  );
}
