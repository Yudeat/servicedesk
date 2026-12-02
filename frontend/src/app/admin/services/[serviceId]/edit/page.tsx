import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { EditServiceForm } from "@/components/admin/edit-service-form";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { ApiError } from "@/lib/server/auth";
import {
  getService,
  type Service,
} from "@/lib/server/services";
import { requireAdmin } from "@/lib/server/session";

export const metadata: Metadata = {
  title: "Edit service | ServiceDesk",
};

type EditServicePageProps = {
  params: Promise<{ serviceId: string }>;
};

async function EditServiceContent({ params }: EditServicePageProps) {
  await connection();

  const { serviceId } = await params;
  let service: Service | null = null;
  let errorMessage: string | null = null;

  try {
    await requireAdmin();
    service = await getService(serviceId);
  } catch (error) {
    // Preserve authentication/role redirects and unexpected failures.
    if (!(error instanceof ApiError)) {
      throw error;
    }

    errorMessage =
      typeof error.detail === "string" && error.detail
        ? error.detail
        : "Unable to load this service.";
  }

  if (errorMessage !== null) {
    return (
      <>
        <AppHeader role="ADMIN" />
        <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-10">
          <Link
            href="/admin/services"
            className="text-sm underline underline-offset-4"
          >
            Back to service management
          </Link>

          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to load service editor</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        </main>
      </>
    );
  }

  if (!service) {
    notFound();
  }

  return (
    <>
      <AppHeader role="ADMIN" />

      <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <Link
          href="/admin/services"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          Back to service management
        </Link>

        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Edit {service.name}
          </h1>
          <p className="break-all text-sm text-muted-foreground">
            Service reference: {service.id}
          </p>
        </header>

        <EditServiceForm service={service} />
      </main>
    </>
  );
}

export default function EditServicePage(props: EditServicePageProps) {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-3xl px-4 py-10 text-muted-foreground"
        >
          Loading service editor...
        </main>
      }
    >
      <EditServiceContent {...props} />
    </Suspense>
  );
}