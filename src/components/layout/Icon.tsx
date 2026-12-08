import {
  LayoutDashboard, Megaphone, Images, GraduationCap, CalendarCheck, Palette, Wallet, Users, Gamepad2, LifeBuoy, Gavel, Award,
  Settings, Brush, ShieldCheck, Inbox, ListChecks, Banknote, QrCode, Shuffle, Timer, Trophy, FileBadge, PiggyBank, BarChart3,
  Bell, User, CalendarDays, UserCog, Building2, Mail, ScrollText, FileText, Home, MessageSquare, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard, Megaphone, Images, GraduationCap, CalendarCheck, Palette, Wallet, Users, Gamepad2, LifeBuoy, Gavel, Award,
  Settings, Brush, ShieldCheck, Inbox, ListChecks, Banknote, QrCode, Shuffle, Timer, Trophy, FileBadge, PiggyBank, BarChart3,
  Bell, User, CalendarDays, UserCog, Building2, Mail, ScrollText, FileText, Home, MessageSquare,
};
export function Icon({ name, className = "h-4 w-4" }: { name: string; className?: string }) {
  const C = ICONS[name] ?? LayoutDashboard;
  return <C className={className} aria-hidden />;
}
