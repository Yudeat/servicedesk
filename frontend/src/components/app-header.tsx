import Link from "next/link";

import { LogoutButton } from "@/components/auth/logout-button";

type AppHeaderProps = {
  role?: "CUSTOMER" | "ADMIN";
};

export function AppHeader({
  role = "CUSTOMER",
}: AppHeaderProps) {
  const isAdmin = role === "ADMIN";

  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link
          href={isAdmin ? "/admin" : "/dashboard"}
          className="text-xl font-semibold tracking-tight"
        >
          ServiceDesk
        </Link>

        <nav
          aria-label="Main navigation"
          className="flex flex-wrap items-center gap-5 text-sm"
        >
          <Link
            href={isAdmin ? "/admin" : "/dashboard"}
            className="text-muted-foreground hover:text-foreground"
          >
            {isAdmin ? "Admin dashboard" : "Dashboard"}
          </Link>

          <Link
            href="/services"
            className="text-muted-foreground hover:text-foreground"
          >
            Services
          </Link>
          {isAdmin && (
  <Link
    href="/admin/bookings"
    className="text-muted-foreground hover:text-foreground"
  >
    Manage bookings
  </Link>
)}

          {!isAdmin && (
            <Link
              href="/bookings"
              className="text-muted-foreground hover:text-foreground"
            >
              My bookings
            </Link>
          )}

          <LogoutButton />
          {isAdmin && (
  <Link
    href="/admin/services"
    className="text-muted-foreground hover:text-foreground"
  >
    Manage services
  </Link>
)}
        </nav>
      </div>
    </header>
  );
}