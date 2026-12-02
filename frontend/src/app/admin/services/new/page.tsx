import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { CreateServiceForm } from "@/components/admin/create-service-form";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { ApiError } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/session";

export const metadata: Metadata = {
  title: "Create service | ServiceDesk",
};

async function CreateServiceContent() {
  await connection();

  let errorMessage: string | null = null;

  try {
    await requireAdmin();
  } catch (error) {
    // Preserve authentication and role-based redirects.
    if (!(error instanceof ApiError)) {
      throw error;
    }

    errorMessage =
      typeof error.detail === "string" && error.detail
        ? error.detail
        : "Unable to verify administrator access.";
  }

  if (errorMessage !== null) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <Alert variant="destructive" role="alert">
          <AlertTitle>Unable to load service creation</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      </main>
    );
  }

  return (
    <>
      <AppHeader role="ADMIN" />

      <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <Link
          href="/admin"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          Back to admin dashboard
        </Link>

        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Create a service
          </h1>
          <p className="text-muted-foreground">
            Add a service customers can browse and request.
          </p>
        </header>

        <CreateServiceForm />
      </main>
    </>
  );
}

export default function CreateServicePage() {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-3xl px-4 py-10 text-muted-foreground"
        >
          Verifying administrator access...
        </main>
      }
    >
      <CreateServiceContent />
    </Suspense>
  );
}