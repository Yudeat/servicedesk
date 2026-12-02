import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/lib/server/session";

export const metadata: Metadata = {
  title: "Dashboard | ServiceDesk",
  description: "Explore services and manage your ServiceDesk bookings.",
};

async function DashboardContent() {
  await connection();

  const user = await requireUser();

  if (user.role === "ADMIN") {
    redirect("/admin");
  }

  return (
    <>
      <AppHeader role="CUSTOMER" />

      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-col gap-6 rounded-2xl border bg-muted/30 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-3">
            <p className="text-sm font-medium text-primary">
              Your workspace
            </p>

            <h1 className="break-words text-3xl font-semibold tracking-tight sm:text-4xl">
              Welcome, {user.full_name}
            </h1>

            <p className="max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
              Find the service you need, choose your preferred time, and
              manage your bookings—all in one place.
            </p>
          </div>

          <Button asChild className="w-full shrink-0 sm:w-auto">
            <Link href="/services">Explore services</Link>
          </Button>
        </header>

        <section aria-labelledby="quick-actions-heading" className="space-y-4">
          <div className="space-y-1">
            <h2
              id="quick-actions-heading"
              className="text-xl font-semibold tracking-tight"
            >
              What would you like to do?
            </h2>

            <p className="text-sm text-muted-foreground">
              Start a new request or pick up where you left off.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <Card className="h-full">
              <CardHeader className="space-y-3">
                <span className="w-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  Discover
                </span>

                <CardTitle>
                  <h3 className="text-lg font-semibold">
                    Find your next service
                  </h3>
                </CardTitle>

                <CardDescription className="leading-6">
                  Browse available services, compare prices and estimated
                  durations, and find the right option for your needs.
                </CardDescription>
              </CardHeader>

              <CardContent className="mt-auto pt-2">
                <Button asChild className="w-full sm:w-auto">
                  <Link href="/services">Browse services</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="h-full">
              <CardHeader className="space-y-3">
                <span className="w-fit rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                  Manage
                </span>

                <CardTitle>
                  <h3 className="text-lg font-semibold">
                    Keep track of your bookings
                  </h3>
                </CardTitle>

                <CardDescription className="leading-6">
                  Review your booking history, check current statuses, and
                  cancel eligible requests when your plans change.
                </CardDescription>
              </CardHeader>

              <CardContent className="mt-auto pt-2">
                <Button
                  asChild
                  variant="outline"
                  className="w-full sm:w-auto"
                >
                  <Link href="/bookings">View my bookings</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </section>

        <section aria-labelledby="account-heading">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2 id="account-heading" className="text-lg font-semibold">
                  Your account
                </h2>
              </CardTitle>

              <CardDescription>
                The profile associated with your bookings.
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
                      Customer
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

function DashboardLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading dashboard"
      className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12"
    >
      <p role="status" className="sr-only">
        Loading your dashboard...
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

        <div className="grid gap-5 md:grid-cols-2">
          {[0, 1].map((item) => (
            <div
              key={item}
              className="space-y-4 rounded-xl border p-6"
            >
              <div className="h-5 w-20 rounded-full bg-muted" />
              <div className="h-6 w-2/3 rounded bg-muted" />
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

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}