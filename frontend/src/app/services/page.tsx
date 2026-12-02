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
import { ApiError } from "@/lib/server/auth";
import {
  getServices,
  type ServiceList,
} from "@/lib/server/services";

export const metadata: Metadata = {
  title: "Services | ServiceDesk",
  description: "Explore available services and find the right option for you.",
};

type SearchParams = Record<string, string | string[] | undefined>;

type ServicesPageProps = {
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
  duration_asc: {
    label: "Duration: shortest first",
    column: "duration_minutes",
    order: "asc",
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

async function ServicesContent({ searchParams }: ServicesPageProps) {
  await connection();

  const params = await searchParams;
  const search = first(params.search).trim();
  const minPrice = first(params.min_price);
  const maxPrice = first(params.max_price);
  const rawSort = first(params.sort) || "name_asc";
  const page = Number(first(params.page) || "1");
  const hasFilters = Boolean(search || minPrice || maxPrice);

  let result: ServiceList | null = null;
  let error: string | null = null;

  try {
    if (!Number.isSafeInteger(page) || page < 1 || page > 100_000) {
      throw new ApiError(422, "Invalid page number.");
    }

    if (!Object.prototype.hasOwnProperty.call(SORT_OPTIONS, rawSort)) {
      throw new ApiError(422, "Invalid sorting option.");
    }

    const sorting = SORT_OPTIONS[rawSort as keyof typeof SORT_OPTIONS];

    const query = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String((page - 1) * PAGE_SIZE),
      sort_by: sorting.column,
      order: sorting.order,
    });

    if (search) query.set("search", search);
    if (minPrice) query.set("min_price", minPrice);
    if (maxPrice) query.set("max_price", maxPrice);

    result = await getServices(query);
  } catch (cause) {
    // Preserve framework redirects and unexpected failures.
    if (!(cause instanceof ApiError)) {
      throw cause;
    }

    error =
      typeof cause.detail === "string" && cause.detail
        ? cause.detail
        : "Unable to load services. Please try again.";
  }

  function pageHref(targetPage: number): string {
    const query = new URLSearchParams({
      sort: rawSort,
      page: String(targetPage),
    });

    if (search) query.set("search", search);
    if (minPrice) query.set("min_price", minPrice);
    if (maxPrice) query.set("max_price", maxPrice);

    return `/services?${query.toString()}`;
  }

  const totalPages = result
    ? Math.max(1, Math.ceil(result.total / PAGE_SIZE))
    : 1;

  return (
    <>
      <AppHeader />

      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        <header className="space-y-3 rounded-2xl border bg-muted/30 p-6 sm:p-8">
          <p className="text-sm font-medium text-primary">
            Service catalog
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Find the right service
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            Explore available services, compare prices and estimated
            durations, and choose what works for you.
          </p>
        </header>

        <section aria-labelledby="filters-heading">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2 id="filters-heading" className="text-lg font-semibold">
                  Refine your search
                </h2>
              </CardTitle>
              <CardDescription>
                Search by name or description, or narrow your price range.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form
                action="/services"
                method="get"
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="service-search">Search services</Label>
                  <Input
                    id="service-search"
                    name="search"
                    type="search"
                    placeholder="Search by name or keyword"
                    defaultValue={search}
                    maxLength={150}
                    className="min-h-10"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="service-min-price">Minimum price</Label>
                  <Input
                    id="service-min-price"
                    name="min_price"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={minPrice}
                    placeholder="No minimum"
                    className="min-h-10"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="service-max-price">Maximum price</Label>
                  <Input
                    id="service-max-price"
                    name="max_price"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={maxPrice}
                    placeholder="No maximum"
                    className="min-h-10"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="service-sort">Sort by</Label>
                  <select
                    id="service-sort"
                    name="sort"
                    defaultValue={rawSort}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    {Object.entries(SORT_OPTIONS).map(([value, option]) => (
                      <option key={value} value={value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-3 border-t pt-4 sm:col-span-2 lg:col-span-4">
                  <Button type="submit" className="min-h-10">
                    Apply filters
                  </Button>
                  <Button asChild variant="ghost" className="min-h-10">
                    <Link href="/services">Reset filters</Link>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </section>

        {error && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to load services</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {result && (
          <section aria-labelledby="results-heading" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                id="results-heading"
                className="text-xl font-semibold tracking-tight"
              >
                {hasFilters ? "Search results" : "Available services"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {result.total} {result.total === 1 ? "service" : "services"}
                {hasFilters ? " found" : " available"}
              </p>
            </div>

            {result.items.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-4 py-10 text-center sm:py-14">
                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold">
                      {page > 1
                        ? "No services on this page"
                        : hasFilters
                          ? "No matching services"
                          : "No services available yet"}
                    </h3>
                    <p className="max-w-md text-sm leading-6 text-muted-foreground">
                      {page > 1
                        ? "Return to the first page to view the available results."
                        : hasFilters
                          ? "Try a different keyword or a wider price range."
                          : "Please check back later for available services."}
                    </p>
                  </div>

                  {(hasFilters || page > 1) && (
                    <Button asChild variant="outline">
                      <Link
                        href={page > 1 ? pageHref(1) : "/services"}
                      >
                        {page > 1 ? "Go to first page" : "Clear filters"}
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {result.items.map((service) => {
                  const detailsHref =
                    `/services/${encodeURIComponent(service.id)}`;

                  return (
                    <Card
                      key={service.id}
                      className="h-full transition-shadow hover:shadow-md"
                    >
                      <CardHeader className="space-y-3">
                        <CardTitle>
                          <h3 className="break-words text-lg font-semibold">
                            <Link
                              href={detailsHref}
                              className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {service.name}
                            </Link>
                          </h3>
                        </CardTitle>

                        <CardDescription className="line-clamp-3 break-words leading-6">
                          {service.description}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="mt-auto space-y-5 pt-2">
                        <dl className="grid grid-cols-2 gap-4 border-t pt-4">
                          <div className="min-w-0">
                            <dt className="text-xs text-muted-foreground">
                              Service price
                            </dt>
                            <dd className="mt-1 break-words text-lg font-semibold tabular-nums">
                              {Number(service.price).toFixed(2)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">
                              Estimated duration
                            </dt>
                            <dd className="mt-1 font-medium">
                              {service.duration_minutes} min
                            </dd>
                          </div>
                        </dl>

                        <Button asChild variant="outline" className="w-full">
                          <Link href={detailsHref}>
                            View details
                            <span className="sr-only">
                              {" "}for {service.name}
                            </span>
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {(result.total > 0 || page > 1) && (
              <nav
                aria-label="Service pagination"
                className="flex flex-wrap items-center justify-between gap-4 border-t pt-5"
              >
                <div>
                  {page > 1 ? (
                    <Button asChild variant="outline">
                      <Link href={pageHref(page - 1)}>Previous</Link>
                    </Button>
                  ) : (
                    <Button variant="outline" disabled>
                      Previous
                    </Button>
                  )}
                </div>

                <p className="text-sm text-muted-foreground">
                  {page <= totalPages
                    ? `Page ${page} of ${totalPages}`
                    : `Page ${page} · ${totalPages} available`}
                </p>

                <div>
                  {page < totalPages ? (
                    <Button asChild variant="outline">
                      <Link href={pageHref(page + 1)}>Next</Link>
                    </Button>
                  ) : (
                    <Button variant="outline" disabled>
                      Next
                    </Button>
                  )}
                </div>
              </nav>
            )}
          </section>
        )}
      </main>
    </>
  );
}

function ServicesLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading services"
      className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12"
    >
      <p role="status" className="sr-only">
        Loading services...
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

        <div className="h-56 rounded-xl border bg-muted/30" />

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-4 rounded-xl border p-6">
              <div className="h-6 w-3/4 rounded bg-muted" />
              <div className="h-4 w-full rounded bg-muted" />
              <div className="h-4 w-5/6 rounded bg-muted" />
              <div className="h-12 rounded bg-muted" />
              <div className="h-9 rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

export default function ServicesPage({ searchParams }: ServicesPageProps) {
  return (
    <Suspense fallback={<ServicesLoading />}>
      <ServicesContent searchParams={searchParams} />
    </Suspense>
  );
}