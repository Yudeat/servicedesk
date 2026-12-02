import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApiError } from "@/lib/server/auth";
import {
  requireAdmin,
  type SessionUser,
} from "@/lib/server/session";

export const metadata: Metadata = {
  title: "Admin dashboard | ServiceDesk",
  description: "Manage services and oversee customer bookings.",
};

const managementActions = [
  {
    label: "Bookings",
    title: "Oversee customer bookings",
    description:
      "Review customer requests, filter by status or preferred date, and update booking progress.",
    href: "/admin/bookings",
    action: "Manage bookings",
  },
  {
    label: "Services",
    title: "Maintain your service catalog",
    description:
      "Update descriptions, pricing, estimated durations, and availability for your services.",
    href: "/admin/services",
    action: "Manage services",
  },
  {
    label: "Customer experience",
    title: "Review available services",
    description:
      "Browse the active catalog and review the service information available to customers.",
    href: "/services",
    action: "Browse catalog",
  },
] as const;

async function AdminDashboardContent() {
  await connection();

  let user: SessionUser | null = null;
  let errorMessage: string | null = null;

  try {
    user = await requireAdmin();
  } catch (error) {
    // Preserve authentication and role-based redirect signals.
    if (!(error instanceof ApiError)) {
      throw error;
    }

    errorMessage =
      typeof error.detail === "string" && error.detail
        ? error.detail
        : "Unable to verify your administrator session.";
  }

  if (errorMessage !== null) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6 space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Admin dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            We could not verify your administrator session.
          </p>
        </div>

        <Alert variant="destructive" role="alert">
          <AlertTitle>Unable to load admin dashboard</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/admin">Try again</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </div>
      </main>
    );
  }

  if (!user) {
    throw new Error("Administrator session was not resolved");
  }

  return (
    <>
      <AppHeader role="ADMIN" />

      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-col gap-6 rounded-2xl border bg-muted/30 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-3">
            <p className="text-sm font-medium text-primary">
              Administration
            </p>

            <h1 className="break-words text-3xl font-semibold tracking-tight sm:text-4xl">
              Welcome, {user.full_name}
            </h1>

            <p className="max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
              Keep your service catalog up to date and move customer
              bookings from request to completion.
            </p>
          </div>

          <Button asChild className="w-full shrink-0 sm:w-auto">
            <Link href="/admin/services/new">Create service</Link>
          </Button>
        </header>

        <section
          aria-labelledby="management-heading"
          className="space-y-4"
        >
          <div className="space-y-1">
            <h2
              id="management-heading"
              className="text-xl font-semibold tracking-tight"
            >
              Manage your workspace
            </h2>

            <p className="text-sm text-muted-foreground">
              Quick access to your day-to-day administrative tasks.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {managementActions.map((item) => (
              <Card key={item.href} className="h-full">
                <CardHeader className="space-y-3">
                  <span className="w-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                    {item.label}
                  </span>

                  <CardTitle>
                    <h3 className="text-lg font-semibold">
                      {item.title}
                    </h3>
                  </CardTitle>

                  <CardDescription className="leading-6">
                    {item.description}
                  </CardDescription>
                </CardHeader>

                <CardContent className="mt-auto pt-2">
                  <Button
                    asChild
                    variant="outline"
                    className="w-full sm:w-auto"
                  >
                    <Link href={item.href}>{item.action}</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <section aria-labelledby="admin-account-heading">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2
                  id="admin-account-heading"
                  className="text-lg font-semibold"
                >
                  Administrator account
                </h2>
              </CardTitle>

              <CardDescription>
                Administrative access follows your current account role.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <dl className="grid gap-6 border-t pt-5 sm:grid-cols-2 lg:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-sm text-muted-foreground">
                    Full name
                  </dt>
                  <dd className="mt-1 break-words font-medium">
                    {user.full_name}
                  </dd>
                </div>

                <div className="min-w-0">
                  <dt className="text-sm text-muted-foreground">
                    Email address
                  </dt>
                  <dd className="mt-1 break-words font-medium">
                    {user.email}
                  </dd>
                </div>

                <div>
                  <dt className="text-sm text-muted-foreground">
                    Account role
                  </dt>
                  <dd className="mt-2">
                    <span className="inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                      Administrator
                    </span>
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </section>
      </main>
    </>
  );
}

function AdminDashboardLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading admin dashboard"
      className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12"
    >
      <p role="status" className="sr-only">
        Loading admin dashboard...
      </p>

      <div
        aria-hidden="true"
        className="space-y-8 motion-safe:animate-pulse"
      >
        <div className="space-y-4 rounded-2xl border bg-muted/30 p-6 sm:p-8">
          <div className="h-4 w-28 rounded bg-muted" />
          <div className="h-10 w-3/4 max-w-md rounded bg-muted" />
          <div className="h-4 w-full max-w-xl rounded bg-muted" />
        </div>

        <div className="space-y-3">
          <div className="h-6 w-56 rounded bg-muted" />
          <div className="h-4 w-3/4 max-w-sm rounded bg-muted" />
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="space-y-4 rounded-xl border p-6"
            >
              <div className="h-5 w-24 rounded-full bg-muted" />
              <div className="h-6 w-3/4 rounded bg-muted" />
              <div className="h-4 w-full rounded bg-muted" />
              <div className="h-4 w-5/6 rounded bg-muted" />
              <div className="h-9 w-36 rounded bg-muted" />
            </div>
          ))}
        </div>

        <div className="h-48 rounded-xl border bg-muted/30" />
      </div>
    </main>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<AdminDashboardLoading />}>
      <AdminDashboardContent />
    </Suspense>
  );
}