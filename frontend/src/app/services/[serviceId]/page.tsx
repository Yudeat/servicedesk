import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
  getService,
  type Service,
} from "@/lib/server/services";

export const metadata: Metadata = {
  title: "Service details | ServiceDesk",
};

type ServicePageProps = {
  params: Promise<{ serviceId: string }>;
};

async function ServiceDetailsContent({ params }: ServicePageProps) {
  await connection();

  const { serviceId } = await params;
  let service: Service | null;

  try {
    service = await getService(serviceId);
  } catch (error) {
    // Preserve authentication redirects and unexpected failures.
    if (!(error instanceof ApiError)) {
      throw error;
    }

    return (
      <>
        <AppHeader />

        <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10 sm:px-6">
          <Link
            href="/services"
            className="text-sm underline underline-offset-4"
          >
            Back to services
          </Link>

          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to load this service</AlertTitle>
            <AlertDescription>
              {typeof error.detail === "string"
                ? error.detail
                : "Please try again later."}
            </AlertDescription>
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
      <AppHeader />

      <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <Link
          href="/services"
          className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Back to services
        </Link>

        <Card>
          <CardHeader>
            <CardDescription>Service details</CardDescription>
            <CardTitle>
              <h1 className="text-3xl font-semibold tracking-tight">
                {service.name}
              </h1>
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-8">
            <section aria-labelledby="service-description">
              <h2
                id="service-description"
                className="mb-3 text-lg font-semibold"
              >
                About this service
              </h2>

              <p className="whitespace-pre-wrap break-words leading-7 text-muted-foreground">
                {service.description}
              </p>
            </section>

            <dl className="grid gap-6 rounded-lg border bg-muted/30 p-5 sm:grid-cols-3">
              <div>
                <dt className="text-sm text-muted-foreground">
                  Price
                </dt>
                <dd className="mt-1 text-xl font-semibold">
                  {Number(service.price).toFixed(2)}
                </dd>
              </div>

              <div>
                <dt className="text-sm text-muted-foreground">
                  Estimated duration
                </dt>
                <dd className="mt-1 font-semibold">
                  {service.duration_minutes} minutes
                </dd>
              </div>

              <div>
                <dt className="text-sm text-muted-foreground">
                  Availability
                </dt>
                <dd className="mt-1 font-semibold">
                  {service.is_active
                    ? "Accepting requests"
                    : "Not accepting requests"}
                </dd>
              </div>
            </dl>

            <Alert>
              <AlertTitle>
                Bookings are preferred-time requests
              </AlertTitle>
             
              <AlertDescription>
                Your requested date and time must be confirmed by an
                administrator. Submitting a request does not guarantee
                a reserved time slot.
              </AlertDescription>
            </Alert>
             {service.is_active && (
  <Link
    href={`/services/${encodeURIComponent(service.id)}/book`}
    className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
  >
    Request a booking
  </Link>
)}
          </CardContent>
        </Card>
      </main>
    </>
  );
}

export default function ServiceDetailsPage(props: ServicePageProps) {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-4xl px-4 py-10 text-muted-foreground"
        >
          Loading service details...
        </main>
      }
    >
      <ServiceDetailsContent {...props} />
    </Suspense>
  );
}