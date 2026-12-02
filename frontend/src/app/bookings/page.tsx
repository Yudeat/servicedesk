import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { CancelBookingButton } from "@/components/bookings/cancel-booking-button";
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
import { Label } from "@/components/ui/label";
import {
  BOOKING_STATUSES,
  formatBookingTime,
  isBookingStatus,
  type BookingList,
} from "@/lib/booking-types";
import { ApiError } from "@/lib/server/auth";
import { getCustomerBookings } from "@/lib/server/bookings";
import { requireUser } from "@/lib/server/session";

export const metadata: Metadata = {
  title: "My bookings | ServiceDesk",
};

type SearchParams = Record<string, string | string[] | undefined>;

type BookingsPageProps = {
  searchParams: Promise<SearchParams>;
};

const PAGE_SIZE = 10;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

async function BookingsContent({ searchParams }: BookingsPageProps) {
  await connection();

  const params = await searchParams;
  const selectedStatus = first(params.status);
  const page = Number(first(params.page) || "1");

  let result: BookingList | null = null;
  let error: string | null = null;

  try {
    const user = await requireUser();

    if (user.role !== "CUSTOMER") {
      throw new ApiError(
        403,
        "This page is for customer booking history. " +
          "Administrators use admin booking management.",
      );
    }

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100_000
    ) {
      throw new ApiError(422, "Invalid page number.");
    }

    if (selectedStatus && !isBookingStatus(selectedStatus)) {
      throw new ApiError(422, "Invalid booking status.");
    }

    const query = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String((page - 1) * PAGE_SIZE),
    });

    if (selectedStatus) {
      query.set("status", selectedStatus);
    }

    result = await getCustomerBookings(query);
  } catch (cause) {
    // Preserve authentication redirects and unexpected failures.
    if (!(cause instanceof ApiError)) {
      throw cause;
    }

    error =
      typeof cause.detail === "string"
        ? cause.detail
        : "Unable to load your bookings. Please try again.";
  }

  function pageHref(targetPage: number): string {
    const query = new URLSearchParams({
      page: String(targetPage),
    });

    if (selectedStatus) {
      query.set("status", selectedStatus);
    }

    return `/bookings?${query.toString()}`;
  }

  const totalPages = result
    ? Math.max(1, Math.ceil(result.total / PAGE_SIZE))
    : 1;

  return (
    <>
      <AppHeader />

      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            My bookings
          </h1>
          <p className="text-muted-foreground">
            Review your requests, preferred times, and current statuses.
          </p>
        </header>

        <Card>
          <CardContent className="pt-6">
            <form
              action="/bookings"
              method="get"
              className="flex flex-wrap items-end gap-4"
            >
              <div className="w-full space-y-2 sm:w-64">
                <Label htmlFor="booking-status">Status</Label>
                <select
                  id="booking-status"
                  name="status"
                  defaultValue={selectedStatus}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">All statuses</option>
                  {BOOKING_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <Button type="submit">Apply filter</Button>

              <Link
                href="/bookings"
                className="py-2 text-sm text-muted-foreground underline underline-offset-4"
              >
                Clear filter
              </Link>
            </form>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to load booking history</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {result && (
          <>
            <p className="text-sm text-muted-foreground">
              {result.total} matching{" "}
              {result.total === 1 ? "booking" : "bookings"}
            </p>

            {result.items.length === 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle>No bookings found</CardTitle>
                  <CardDescription>
                    {selectedStatus
                      ? "No bookings match this status on the current page."
                      : "No bookings are available on this page."}
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex flex-wrap gap-5">
                  <Link
                    href="/services"
                    className="text-sm font-medium underline underline-offset-4"
                  >
                    Browse services
                  </Link>

                  <Link
                    href="/bookings"
                    className="text-sm underline underline-offset-4"
                  >
                    View all bookings
                  </Link>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-5">
                {result.items.map((booking) => (
                  <Card key={booking.id}>
                    <CardHeader>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-2">
                          <CardTitle>
                            Booking {booking.id.slice(0, 8)}
                          </CardTitle>
                          <CardDescription className="break-all">
                            Reference: {booking.id}
                          </CardDescription>
                        </div>

                        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                          {booking.status.replaceAll("_", " ")}
                        </span>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-6">
                      <dl className="grid gap-5 sm:grid-cols-2">
                        <div>
                          <dt className="text-sm text-muted-foreground">
                            Preferred time
                          </dt>
                          <dd className="mt-1 font-medium">
                            <time dateTime={booking.scheduled_at}>
                              {formatBookingTime(booking.scheduled_at)}
                            </time>
                          </dd>
                        </div>

                        <div>
                          <dt className="text-sm text-muted-foreground">
                            Submitted
                          </dt>
                          <dd className="mt-1 font-medium">
                            <time dateTime={booking.created_at}>
                              {formatBookingTime(booking.created_at)}
                            </time>
                          </dd>
                        </div>

                        <div>
                          <dt className="text-sm text-muted-foreground">
                            Booked price
                          </dt>
                          <dd className="mt-1 font-medium">
                            {Number(booking.total_price).toFixed(2)}
                          </dd>
                        </div>

                        <div>
                          <dt className="text-sm text-muted-foreground">
                            Booked duration
                          </dt>
                          <dd className="mt-1 font-medium">
                            {booking.duration_minutes} minutes
                          </dd>
                        </div>
                      </dl>

                      <div className="space-y-2">
                        <h2 className="text-sm font-medium">
                          Booking details
                        </h2>
                        <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                          {booking.notes || "No additional details provided."}
                        </p>
                      </div>

                      <div className="space-y-2 border-t pt-4">
                        <p className="break-all text-xs text-muted-foreground">
                          Service reference: {booking.service_id}
                        </p>

                        <Link
                          href={`/services/${encodeURIComponent(booking.service_id)}`}
                          className="inline-block text-sm font-medium underline underline-offset-4"
                        >
                          View current service details
                        </Link>

                        <p className="text-xs text-muted-foreground">
                          Booked price and duration remain unchanged if
                          the service is edited. Current service details
                          may be unavailable if it has been deactivated.
                        </p>
                      </div>

                      {(booking.status === "PENDING" ||
                        booking.status === "CONFIRMED") && (
                        <div className="border-t pt-4">
                          <CancelBookingButton bookingId={booking.id} />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            <nav
              aria-label="Booking pagination"
              className="flex flex-wrap items-center justify-between gap-4"
            >
              {page > 1 ? (
                <Link
                  href={pageHref(page - 1)}
                  className="rounded-md border px-4 py-2 text-sm hover:bg-accent"
                >
                  Previous
                </Link>
              ) : (
                <span />
              )}

              <span className="text-sm text-muted-foreground">
                Page {page} · {totalPages} total{" "}
                {totalPages === 1 ? "page" : "pages"}
              </span>

              {page < totalPages ? (
                <Link
                  href={pageHref(page + 1)}
                  className="rounded-md border px-4 py-2 text-sm hover:bg-accent"
                >
                  Next
                </Link>
              ) : (
                <span />
              )}
            </nav>
          </>
        )}
      </main>
    </>
  );
}

export default function BookingsPage(props: BookingsPageProps) {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-5xl px-4 py-10 text-muted-foreground"
        >
          Loading your bookings...
        </main>
      }
    >
      <BookingsContent {...props} />
    </Suspense>
  );
}