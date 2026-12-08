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
    <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <Logo href="/panel" />
        <div className="flex items-center gap-1.5">
          <Link href="/" className="btn-ghost btn-sm hidden sm:inline-flex">Siteye dön</Link>
          <ThemeToggle />
          <Link href="/panel/bildirimler" className="btn-ghost relative h-9 w-9 !p-0" aria-label={`Bildirimler (${unread} okunmamış)`}>
            <Bell className="h-4 w-4" />
            {unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
          </Link>
          <Link href="/panel/hesap" className="ml-1 flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-surface-2">
            <Avatar name={user.name} src={user.avatarUrl} size={30} />
            <span className="hidden text-sm font-medium md:block">{user.name}</span>
          </Link>
          <form action={logoutAction}><button className="btn-ghost btn-sm">Çıkış</button></form>
        </div>
      </div>
    </header>
  );
}
