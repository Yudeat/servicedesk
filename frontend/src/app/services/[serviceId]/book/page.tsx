import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { BookingForm } from "@/components/bookings/booking-form";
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
import { requireUser } from "@/lib/server/session";

export const metadata: Metadata = {
  title: "Request a booking | ServiceDesk",
};

type BookingPageProps = {
  params: Promise<{ serviceId: string }>;
};

async function BookingPageContent({ params }: BookingPageProps) {
  await connection();

  const { serviceId } = await params;

  let service: Service | null = null;
  let customerAccount = false;
  let errorMessage: string | null = null;

  // Fetch data only. Do not construct JSX inside this block.
  try {
    const user = await requireUser();
    customerAccount = user.role === "CUSTOMER";

    if (customerAccount) {
      service = await getService(serviceId);
    }
  } catch (error) {
    // Preserve authentication redirects and unexpected failures.
    if (!(error instanceof ApiError)) {
      throw error;
    }

    errorMessage =
      typeof error.detail === "string" && error.detail
        ? error.detail
        : "Please try again later.";
  }

  if (errorMessage !== null) {
    return (
      <>
        <AppHeader />

        <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-10 sm:px-6">
          <Link
            href="/services"
            className="text-sm underline underline-offset-4"
          >
            Back to services
          </Link>

          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to load the booking form</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        </main>
      </>
    );
  }

  if (!customerAccount) {
    return (
      <>
        <AppHeader />

        <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-10 sm:px-6">
          <Link
            href="/services"
            className="text-sm underline underline-offset-4"
          >
            Back to services
          </Link>

          <Alert>
            <AlertTitle>Customer account required</AlertTitle>
            <AlertDescription>
              Administrators manage bookings but cannot create customer
              bookings through this page.
            </AlertDescription>
          </Alert>
        </main>
      </>
    );
  }

  if (!service || !service.is_active) {
    notFound();
  }

  return (
    <>
      <AppHeader />

      <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <Link
          href={`/services/${encodeURIComponent(service.id)}`}
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          Back to service details
        </Link>

        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Request {service.name}
          </h1>
          <p className="text-muted-foreground">
            Submit a preferred-time request for administrator review.
          </p>
        </div>

        <BookingForm
          service={{
            id: service.id,
            name: service.name,
            price: service.price,
            duration_minutes: service.duration_minutes,
          }}
        />
      </main>
    </>
  );
}

export default function BookingPage(props: BookingPageProps) {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-3xl px-4 py-10 text-muted-foreground"
        >
          Loading booking form...
        </main>
      }
    >
      <BookingPageContent {...props} />
    </Suspense>
  );
}