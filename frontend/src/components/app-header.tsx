"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { LogoutButton } from "@/components/auth/logout-button";

type AppHeaderProps = {
  role?: "CUSTOMER" | "ADMIN";
};

type NavigationItem = {
  href: string;
  label: string;
  exact?: boolean;
};

export function AppHeader({ role = "CUSTOMER" }: AppHeaderProps) {
  const pathname = usePathname();
  const isAdmin = role === "ADMIN";
  const dashboardHref = isAdmin ? "/admin" : "/dashboard";

  const navigation: NavigationItem[] = isAdmin
    ? [
        { href: "/admin", label: "Dashboard", exact: true },
        { href: "/admin/services", label: "Manage services" },
        { href: "/admin/bookings", label: "Manage bookings" },
        { href: "/services", label: "Service catalog" },
      ]
    : [
        { href: "/dashboard", label: "Dashboard", exact: true },
        { href: "/services", label: "Services" },
        { href: "/bookings", label: "My bookings" },
      ];

  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-4 lg:justify-start">
          <Link
            href={dashboardHref}
            className="rounded-md text-xl font-semibold tracking-tight outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            ServiceDesk
          </Link>

          <span className="shrink-0 rounded-full border bg-muted/50 px-3 py-1 text-xs font-medium text-muted-foreground">
            {isAdmin ? "Admin workspace" : "Customer workspace"}
          </span>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between lg:items-center lg:justify-end">
          <nav aria-label="Main navigation" className="min-w-0">
            <ul className="flex flex-wrap items-center gap-1">
              {navigation.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname === item.href ||
                    pathname?.startsWith(`${item.href}/`);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={[
                        "inline-flex min-h-10 items-center rounded-md px-3 py-2 text-sm font-medium",
                        "outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                        isActive
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                      ].join(" ")}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="shrink-0 border-t pt-3 sm:border-t-0 sm:border-l sm:pl-4 sm:pt-0">
            <LogoutButton />
          </div>
        </div>
      </div>
    </header>
  );
}
