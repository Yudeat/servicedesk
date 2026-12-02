import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { LogoutButton } from "@/components/auth/logout-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/lib/server/session";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Dashboard | ServiceDesk",
};

async function DashboardContent() {
  await connection();
  const user = await requireUser();
  if (user.role === "ADMIN") {
  redirect("/admin");
}

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            ServiceDesk
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Welcome, {user.full_name}
          </h1>
        </div>
        <LogoutButton />
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Your account</CardTitle>
          <CardDescription>
            You are signed in with a verified ServiceDesk session.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <dl className="grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Email</dt>
              <dd className="mt-1 break-words font-medium">{user.email}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Account role</dt>
              <dd className="mt-1 font-medium">
                {user.role === "ADMIN" ? "Administrator" : "Customer"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      <Link
  href="/services"
  className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
>
  Browse services
</Link>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-5xl px-4 py-10 text-muted-foreground"
        >
          Loading your dashboard...
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}