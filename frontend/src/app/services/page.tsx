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

  let result: ServiceList | null = null;
  let error: string | null = null;

  try {
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100_000
    ) {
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

    if (search) {
      query.set("search", search);
    }

    if (minPrice) {
      query.set("min_price", minPrice);
    }

    if (maxPrice) {
      query.set("max_price", maxPrice);
    }

    result = await getServices(query);
  } catch (cause) {
    // Preserve framework redirect signals and unexpected failures.
    if (!(cause instanceof ApiError)) {
      throw cause;
    }

    error =
      typeof cause.detail === "string"
        ? cause.detail
        : "Check your filters and try again.";
  }

  function pageHref(targetPage: number): string {
    const query = new URLSearchParams({
      sort: rawSort,
      page: String(targetPage),
    });

    if (search) {
      query.set("search", search);
    }

    if (minPrice) {
      query.set("min_price", minPrice);
    }

    if (maxPrice) {
      query.set("max_price", maxPrice);
    }

    return `/services?${query.toString()}`;
  }

  const totalPages = result
    ? Math.max(1, Math.ceil(result.total / PAGE_SIZE))
    : 1;

  return (
    <>
      <AppHeader />

      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Available services
          </h1>
          <p className="text-muted-foreground">
            Browse services and find the right option for your needs.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Find a service</CardTitle>
            <CardDescription>
              Search by name or description and narrow your price range.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              action="/services"
              method="get"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-2">
                <Label htmlFor="service-search">Search</Label>
                <Input
                  id="service-search"
                  name="search"
                  placeholder="For example, laptop"
                  defaultValue={search}
                  maxLength={150}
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
                  placeholder="Any"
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
                  placeholder="Any"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="service-sort">Sort by</Label>
                <select
                  id="service-sort"
                  name="sort"
                  defaultValue={rawSort}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {Object.entries(SORT_OPTIONS).map(([value, option]) => (
                    <option key={value} value={value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-4 sm:col-span-2 lg:col-span-4">
                <Button type="submit">Apply filters</Button>

                <Link
                  href="/services"
                  className="text-sm text-muted-foreground underline underline-offset-4"
                >
                  Clear filters
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to load services</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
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
                <CardContent className="space-y-2 py-8 text-center">
                  <h2 className="font-semibold">No services found</h2>

                  <p className="text-sm text-muted-foreground">
                    Try different filters or return to the first page.
                  </p>

                  <Link
                    href="/services"
                    className="inline-block text-sm underline underline-offset-4"
                  >
                    View available services
                  </Link>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {result.items.map((service) => {
                  const detailsHref =
                    `/services/${encodeURIComponent(service.id)}`;

                  return (
                    <Card key={service.id} className="h-full">
                      <CardHeader>
                        <CardTitle>
                          <Link
                            href={detailsHref}
                            className="hover:underline"
                          >
                            {service.name}
                          </Link>
                        </CardTitle>

                        <CardDescription className="line-clamp-3">
                          {service.description}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="flex flex-wrap justify-between gap-3 text-sm">
                        <span className="font-semibold">
                          Price: {Number(service.price).toFixed(2)}
                        </span>

                        <span className="text-muted-foreground">
                          {service.duration_minutes} minutes
                        </span>

                        <Link
                          href={detailsHref}
                          className="w-full text-sm font-medium underline underline-offset-4"
                        >
                          View details
                          <span className="sr-only">
                            {" "}for {service.name}
                          </span>
                        </Link>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            <nav
              aria-label="Service pagination"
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

export default function ServicesPage({
  searchParams,
}: ServicesPageProps) {
  return (
    <Suspense
      fallback={
        <main
          role="status"
          className="mx-auto w-full max-w-6xl px-4 py-10 text-muted-foreground"
        >
          Loading services...
        </main>
      }
    >
      <ServicesContent searchParams={searchParams} />
    </Suspense>
  );
}