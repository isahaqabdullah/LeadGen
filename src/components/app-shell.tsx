"use client";

import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { BarChart3, ClipboardCheck, Database, FileSpreadsheet, Mail, Users } from "lucide-react";

import { Button, NavLink } from "@/components/ui-kit";

const nav = [
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/review", label: "Review", icon: ClipboardCheck },
  { href: "/imports", label: "Imports", icon: FileSpreadsheet },
  { href: "/icps", label: "ICPs", icon: Database },
  { href: "/campaigns", label: "Campaigns", icon: Mail },
  { href: "/analytics", label: "Analytics", icon: BarChart3 }
];

export function AppShell({
  email,
  children
}: {
  email?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-4 py-6 lg:px-8">
        <header className="sticky top-4 z-20 rounded-[32px] border border-white/70 bg-white/72 px-6 py-4 shadow-panel backdrop-blur">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-clay">Outbound operations</p>
              <h1 className="font-display text-3xl">AI-assisted pipeline control</h1>
            </div>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <nav className="flex flex-wrap gap-2">
                {nav.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

                  return (
                    <NavLink active={active} href={item.href} key={item.href}>
                      <span className="inline-flex items-center gap-2">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                    </NavLink>
                  );
                })}
              </nav>
              <div className="flex items-center gap-3 rounded-full bg-ink/5 px-4 py-2 text-sm text-ink/70">
                <span>{email}</span>
                <Button
                  variant="ghost"
                  className="h-9 px-4"
                  onClick={() => {
                    signOut({ callbackUrl: "/login" });
                  }}
                >
                  Sign out
                </Button>
              </div>
            </div>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
