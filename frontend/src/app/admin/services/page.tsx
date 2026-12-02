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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAdminServices } from "@/lib/server/admin-services";
import { ApiError } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/session";
import type { ServiceList } from "@/lib/server/services";

export const metadata: Metadata = {
  title: "Manage services | ServiceDesk",
};

type SearchParams = Record<string, string | string[] | undefined>;

type AdminServicesPageProps = {
  searchParams: Promise<SearchParams>;
};

const PAGE_SIZE = 12;

const SORT_OPTIONS = {
  name_asc: {
    label: "Name: A–Z",
    column: "name",
    order: "asc",
  },
  price_asc: {
    label: "Price: low to high",
    column: "price",
    order: "asc",
  },
  price_desc: {
    label: "Price: high to low",
    column: "price",
    order: "desc",
  },
  newest: {
    label: "Newest first",
    column: "created_at",
    order: "desc",
  },
} as const;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

async function AdminServicesContent({
  searchParams,
}: AdminServicesPageProps) {
  await connection();

  const params = await searchParams;
  const search = first(params.search).trim();
  const availability = first(params.availability) || "all";
  const selectedSort = first(params.sort) || "name_asc";
  const page = Number(first(params.page) || "1");

  let result: ServiceList | null = null;
  let errorMessage: string | null = null;

  try {
    await requireAdmin();

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100_000
    ) {
      throw new ApiError(422, "Invalid page number.");
    }

    if (!["all", "active", "inactive"].includes(availability)) {
      throw new ApiError(422, "Invalid availability filter.");
    }

    if (
      !Object.prototype.hasOwnProperty.call(
        SORT_OPTIONS,
        selectedSort,
      )
    ) {
      throw new ApiError(422, "Invalid sorting option.");
    }

    const sorting =
      SORT_OPTIONS[selectedSort as keyof typeof SORT_OPTIONS];

    const query = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String((page - 1) * PAGE_SIZE),
      sort_by: sorting.column,
      order: sorting.order,
    });

    if (search) {
      query.set("search", search);
    }

    if (availability !== "all") {
      query.set(
        "is_active",
        availability === "active" ? "true" : "false",
      );
    }

    result = await getAdminServices(query);
  } catch (error) {
    // Preserve authentication/role redirects and unexpected failures.
    if (!(error instanceof ApiError)) {
      throw error;
    }

    errorMessage =
      typeof error.detail === "string" && error.detail
        ? error.detail
        : "Unable to load services. Check your filters and try again.";
  }

  function pageHref(targetPage: number): string {
    const query = new URLSearchParams({
      page: String(targetPage),
      availability,
      sort: selectedSort,
    });

    if (search) {
      query.set("search", search);
    }

    return `/admin/services?${query.toString()}`;
  }

  const totalPages = result
    ? Math.max(1, Math.ceil(result.total / PAGE_SIZE))
    : 1;

  return (
    <>
      <AppHeader role="ADMIN" />

      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <header className="flex flex-wrap items-start justify-between gap-5">
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">
              Administration
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              Service catalog
            </h1>
            <p className="text-muted-foreground">
              Review active and inactive services.
            </p>
          </div>

          <Link
            href="/admin/services/new"
            className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Create service
          </Link>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Find services</CardTitle>
            <CardDescription>
              Search the catalog and filter by availability.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              action="/admin/services"
              method="get"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <div className="space-y-2">
                <Label htmlFor="admin-service-search">Search</Label>
                <Input
                  id="admin-service-search"
                  name="search"
                  placeholder="Service name or description"
                  defaultValue={search}
                  maxLength={150}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="admin-service-availability">
                  Availability
                </Label>
                <select
                  id="admin-service-availability"
                  name="availability"
                  defaultValue={availability}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="all">Active and inactive</option>
                  <option value="active">Active only</option>
                  <option value="inactive">Inactive only</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="admin-service-sort">Sort by</Label>
                <select
                  id="admin-service-sort"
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

              <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-3">
                <Button type="submit">Apply filters</Button>
                <Link
                  href="/admin/services"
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
            <AlertTitle>Unable to load service catalog</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        {result && (
          <>
            <p className="text-sm text-muted-foreground">
              {result.total} matching{" "}
              {result.total === 1 ? "service" : "services"}
            </p>

            {result.items.length === 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle>No services found</CardTitle>
                  <CardDescription>
                    No services are available for these filters and page.
                  </CardDescription>
                </CardHeader>

                <CardContent>
                  <Link
                    href="/admin/services"
                    className="text-sm underline underline-offset-4"
                  >
                    View the full catalog
                  </Link>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {result.items.map((service) => (
                  <Card key={service.id} className="h-full">
                    <CardHeader>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <CardTitle>{service.name}</CardTitle>
                        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                          {service.is_active ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <CardDescription className="line-clamp-3">
                        {service.description}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-5">
                      <dl className="grid grid-cols-2 gap-4">
                        <div>
                          <dt className="text-sm text-muted-foreground">
                            Price
                          </dt>
                          <dd className="mt-1 font-medium">
                            {Number(service.price).toFixed(2)}
                          </dd>
                        </div>

                        <div>
                          <dt className="text-sm text-muted-foreground">
                            Duration
                          </dt>
                          <dd className="mt-1 font-medium">
                            {service.duration_minutes} minutes
                          </dd>
                        </div>
                      </dl>

                      <p className="break-all text-xs text-muted-foreground">
                        Reference: {service.id}
                      </p>
<Link
  href={`/admin/services/${encodeURIComponent(service.id)}/edit`}
  className="mr-4 inline-flex rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent"
>
  Edit service
</Link>
                      <Link
                        href={`/services/${encodeURIComponent(service.id)}`}
                        className="inline-block text-sm font-medium underline underline-offset-4"
                      >
                        View details
                      </Link>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            <nav
              aria-label="Admin service pagination"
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

export default function AdminServicesPage(
  props: AdminServicesPageProps,
) {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-6xl px-4 py-10 text-muted-foreground"
        >
          Loading service catalog...
        </main>
      }
    >
      <AdminServicesContent {...props} />
    </Suspense>
  );
}