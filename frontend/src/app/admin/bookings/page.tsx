import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BookingStatusControl } from "@/components/admin/booking-status-control";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BOOKING_STATUSES,
  formatBookingTime,
  isBookingStatus,
  type BookingList,
} from "@/lib/booking-types";
import { ApiError } from "@/lib/server/auth";
import { getAdminBookings } from "@/lib/server/bookings";
import { requireAdmin } from "@/lib/server/session";

export const metadata: Metadata = {
  title: "Admin bookings | ServiceDesk",
};

type SearchParams = Record<string, string | string[] | undefined>;

type AdminBookingsPageProps = {
  searchParams: Promise<SearchParams>;
};

const PAGE_SIZE = 10;

const SORT_OPTIONS = {
  scheduled_asc: {
    label: "Preferred time: earliest first",
    column: "scheduled_at",
    order: "asc",
  },
  scheduled_desc: {
    label: "Preferred time: latest first",
    column: "scheduled_at",
    order: "desc",
  },
  newest: {
    label: "Submission: newest first",
    column: "created_at",
    order: "desc",
  },
} as const;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function dateBoundary(value: string, exclusiveEnd = false): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(422, "Enter a valid calendar date.");
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new ApiError(422, "Enter a valid calendar date.");
  }

  if (exclusiveEnd) {
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return date.toISOString();
}

async function AdminBookingsContent({ searchParams }: AdminBookingsPageProps) {
  await connection();

  const params = await searchParams;
  const selectedStatus = first(params.status);
  const dateFrom = first(params.date_from);
  const dateTo = first(params.date_to);
  const selectedSort = first(params.sort) || "scheduled_asc";
  const page = Number(first(params.page) || "1");

  let result: BookingList | null = null;
  let errorMessage: string | null = null;

  try {
    await requireAdmin();

    if (!Number.isSafeInteger(page) || page < 1 || page > 100_000) {
      throw new ApiError(422, "Invalid page number.");
    }

    if (selectedStatus && !isBookingStatus(selectedStatus)) {
      throw new ApiError(422, "Invalid booking status.");
    }

    if (!Object.prototype.hasOwnProperty.call(SORT_OPTIONS, selectedSort)) {
      throw new ApiError(422, "Invalid sorting option.");
    }

    const sorting = SORT_OPTIONS[selectedSort as keyof typeof SORT_OPTIONS];

    const scheduledFrom = dateFrom ? dateBoundary(dateFrom) : null;

    const scheduledTo = dateTo ? dateBoundary(dateTo, true) : null;

    if (
      scheduledFrom &&
      scheduledTo &&
      Date.parse(scheduledFrom) >= Date.parse(scheduledTo)
    ) {
      throw new ApiError(
        422,
        "The start date must not be after the through date.",
      );
    }

    const query = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String((page - 1) * PAGE_SIZE),
      sort_by: sorting.column,
      order: sorting.order,
    });

    if (selectedStatus) {
      query.set("status", selectedStatus);
    }

    if (scheduledFrom) {
      query.set("scheduled_from", scheduledFrom);
    }

    if (scheduledTo) {
      query.set("scheduled_to", scheduledTo);
    }

    result = await getAdminBookings(query);
  } catch (error) {
    // Preserve role/authentication redirects and unexpected failures.
    if (!(error instanceof ApiError)) {
      throw error;
    }

    errorMessage =
      typeof error.detail === "string" && error.detail
        ? error.detail
        : "Unable to load bookings. Check your filters and try again.";
  }

  function pageHref(targetPage: number): string {
    const query = new URLSearchParams({
      page: String(targetPage),
      sort: selectedSort,
    });

    if (selectedStatus) {
      query.set("status", selectedStatus);
    }

    if (dateFrom) {
      query.set("date_from", dateFrom);
    }

    if (dateTo) {
      query.set("date_to", dateTo);
    }

    return `/admin/bookings?${query.toString()}`;
  }

  const totalPages = result
    ? Math.max(1, Math.ceil(result.total / PAGE_SIZE))
    : 1;

  return (
    <>
      <AppHeader role="ADMIN" />

      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <header className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            Administration
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Customer bookings
          </h1>
          <p className="text-muted-foreground">
            Review requests across customers. Dates and times below use UTC.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Filter bookings</CardTitle>
            <CardDescription>
              Date filters apply to preferred booking time, not submission time.
              Both selected calendar dates are included.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              action="/admin/bookings"
              method="get"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-2">
                <Label htmlFor="admin-booking-status">Status</Label>
                <select
                  id="admin-booking-status"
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

              <div className="space-y-2">
                <Label htmlFor="admin-date-from">From date — UTC</Label>
                <Input
                  id="admin-date-from"
                  name="date_from"
                  type="date"
                  defaultValue={dateFrom}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="admin-date-to">Through date — UTC</Label>
                <Input
                  id="admin-date-to"
                  name="date_to"
                  type="date"
                  defaultValue={dateTo}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="admin-booking-sort">Sort by</Label>
                <select
                  id="admin-booking-sort"
                  name="sort"
                  defaultValue={selectedSort}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {Object.entries(SORT_OPTIONS).map(([value, option]) => (
                    <option key={value} value={value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
                <Button type="submit">Apply filters</Button>
                <Link
                  href="/admin/bookings"
                  className="text-sm text-muted-foreground underline underline-offset-4"
                >
                  Clear filters
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>

        {errorMessage !== null && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to load bookings</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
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
                    No bookings are available for these filters and page.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Link
                    href="/admin/bookings"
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
                      <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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

                      <details className="rounded-lg border p-4">
                        <summary className="cursor-pointer text-sm font-medium">
                          Booking details and references
                        </summary>

                        <div className="mt-4 space-y-5">
                          <div>
                            <h2 className="text-sm font-medium">
                              Customer notes
                            </h2>
                            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                              {booking.notes ||
                                "No additional details provided."}
                            </p>
                          </div>

                          <dl className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <dt className="text-sm text-muted-foreground">
                                Customer reference
                              </dt>
                              <dd className="mt-1 break-all text-sm">
                                {booking.customer_id}
                              </dd>
                            </div>

                            <div>
                              <dt className="text-sm text-muted-foreground">
                                Service reference
                              </dt>
                              <dd className="mt-1 break-all text-sm">
                                {booking.service_id}
                              </dd>
                            </div>

                            <div>
                              <dt className="text-sm text-muted-foreground">
                                Last updated
                              </dt>
                              <dd className="mt-1 text-sm">
                                {formatBookingTime(booking.updated_at)}
                              </dd>
                            </div>
                          </dl>
                        </div>
                      </details>
                      <div className="border-t pt-4">
                        <BookingStatusControl
                          key={`${booking.id}:${booking.status}`}
                          bookingId={booking.id}
                          currentStatus={booking.status}
                        />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            <nav
              aria-label="Admin booking pagination"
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

export default function AdminBookingsPage(props: AdminBookingsPageProps) {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-6xl px-4 py-10 text-muted-foreground"
        >
          Loading customer bookings...
        </main>
      }
    >
      <AdminBookingsContent {...props} />
    </Suspense>
  );
}
