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
};

async function AdminDashboardContent() {
  await connection();

  let user: SessionUser | null = null;
  let errorMessage: string | null = null;

  try {
    user = await requireAdmin();
  } catch (error) {
    // Preserve login and customer-access redirects.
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
      <main className="mx-auto w-full max-w-4xl px-4 py-10">
        <Alert variant="destructive" role="alert">
          <AlertTitle>Unable to load admin dashboard</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      </main>
    );
  }

  if (!user) {
    throw new Error("Administrator session was not resolved");
  }

  return (
    <>
      <AppHeader role="ADMIN" />

      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <header className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            Administration
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Welcome, {user.full_name}
          </h1>
          <p className="text-muted-foreground">
            Your administrator session has been verified.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Administrator account</CardTitle>
            <CardDescription>
              Administrative access follows your current database role.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <dl className="grid gap-6 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">
                  Email
                </dt>
                <dd className="mt-1 break-words font-medium">
                  {user.email}
                </dd>
              </div>

              <div>
                <dt className="text-sm text-muted-foreground">
                  Role
                </dt>
                <dd className="mt-1 font-medium">
                  Administrator
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Customer-facing catalog</CardTitle>
            <CardDescription>
              Review the active services customers can request.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <Link
              href="/services"
              className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Browse active services
            </Link>
          </CardContent>
        </Card>
        <Card>
  <CardHeader>
    <CardTitle>Booking management</CardTitle>
    <CardDescription>
      Review all customer bookings and filter by status or preferred date.
    </CardDescription>
  </CardHeader>

  <CardContent>
    <Link
      href="/admin/bookings"
      className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
    >
      Manage bookings
    </Link>
  </CardContent>
</Card>
<Card>
  <CardHeader>
    <CardTitle>Service creation</CardTitle>
    <CardDescription>
      Add service descriptions, pricing, and estimated duration.
    </CardDescription>
  </CardHeader>

  <CardContent>
    <Link
  href="/admin/services"
  className="mr-4 inline-flex rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent"
>
  Manage services
</Link>
    <Link
      href="/admin/services/new"
      className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
    >
      Create service
    </Link>
  </CardContent>
</Card>
      </main>
    </>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-6xl px-4 py-10 text-muted-foreground"
        >
          Loading admin dashboard...
        </main>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}