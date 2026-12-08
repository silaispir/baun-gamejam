import Link from "next/link";
import { Bell } from "lucide-react";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { Logo } from "./Logo";
import { ThemeToggle } from "@/components/ui/client";
import { Avatar } from "@/components/ui";
import { logoutAction } from "@/server/auth-actions";

export async function PanelHeader({ user }: { user: CurrentUser }) {
  const unread = await db.notification.count({ where: { userId: user.id, readAt: null } });
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-5">
        <div className="flex items-center gap-4">
          <Logo href="/panel" />
          <span className="hidden h-5 w-px bg-border md:block" aria-hidden />
          <span className="eyebrow hidden md:block">Yönetim paneli</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Link href="/" className="btn-ghost btn-sm hidden sm:inline-flex">Siteye dön</Link>
          <ThemeToggle />
          <Link href="/panel/bildirimler" className="btn-ghost relative h-9 w-9 !p-0" aria-label={`Bildirimler (${unread} okunmamış)`}>
            <Bell className="h-4 w-4" />
            {unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded bg-accent px-1 font-mono text-[9px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>}
          </Link>
          <Link href="/panel/hesap" className="ml-1 flex items-center gap-2.5 rounded-lg border border-transparent py-1 pl-1 pr-2.5 hover:border-border hover:bg-surface-2/60">
            <Avatar name={user.name} src={user.avatarUrl} size={28} />
            <span className="hidden leading-tight md:block"><span className="block text-[13px] font-medium">{user.name}</span><span className="block font-mono text-[10px] text-muted">{user.email}</span></span>
          </Link>
          <form action={logoutAction}><button className="btn-ghost btn-sm">Çıkış</button></form>
        </div>
      </div>
    </header>
  );
}
