import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "ServiceDesk | Service booking made simple",
  description:
    "Browse services, request a preferred booking time, and manage your bookings with ServiceDesk.",
};

const steps = [
  {
    number: "01",
    title: "Find the right service",
    description:
      "Search available services and compare pricing, descriptions, and estimated duration.",
  },
  {
    number: "02",
    title: "Choose your preferred time",
    description:
      "Select a date and time, then add the details needed for your service request.",
  },
  {
    number: "03",
    title: "Manage your booking",
    description:
      "Follow your booking status and manage eligible cancellations from your account.",
  },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <Link href="/" className="text-xl font-semibold tracking-tight">
            ServiceDesk
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-3">
            <Button asChild variant="ghost">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/register">Create account</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <section className="grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
          <div className="space-y-6">
            <p className="text-sm font-semibold tracking-wide text-primary">
              LESS ADMIN. MORE PEACE OF MIND.
            </p>
            <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              The service you need.
              <br />
              A simpler way to book.
            </h1>
            <p className="max-w-xl text-lg leading-8 text-muted-foreground">
              Find a service, request your preferred time, and manage your
              bookings—all in one straightforward workspace.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/services">Explore services</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/register">Get started</Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-medium text-foreground underline underline-offset-4"
              >
                Sign in to your workspace
              </Link>
            </p>
          </div>

          <aside
            aria-label="Booking workflow"
            className="rounded-3xl border bg-muted/30 p-6 sm:p-8"
          >
            <p className="text-sm font-medium text-muted-foreground">
              FROM SEARCH TO SERVICE
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              Everything in one place
            </h2>
            <ol className="mt-8 space-y-6">
              {steps.map((step) => (
                <li key={step.number} className="flex items-start gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border bg-background text-sm font-semibold text-primary">
                    {step.number}
                  </span>
                  <div className="space-y-1">
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="text-sm leading-6 text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        </section>

        <section
          aria-labelledby="how-it-works"
          className="space-y-8 border-t py-12 sm:py-16"
        >
          <div className="space-y-2">
            <h2
              id="how-it-works"
              className="text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              A clear path from request to completion
            </h2>
            <p className="text-muted-foreground">
              Know what you are booking and where your request stands.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {steps.map((step) => (
              <Card key={step.number} className="h-full">
                <CardHeader className="space-y-3">
                  <p className="text-sm font-semibold text-primary">
                    Step {step.number}
                  </p>
                  <CardTitle>{step.title}</CardTitle>
                  <CardDescription className="leading-6">
                    {step.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-auto border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <p className="font-medium text-foreground">ServiceDesk</p>
          <p>Service booking, without the extra steps.</p>
        </div>
      </footer>
    </div>
  );
}
