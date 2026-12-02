"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";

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
import { Textarea } from "@/components/ui/textarea";
import { preferredTimeToUtc } from "@/lib/booking-time";
import { postJson } from "@/lib/client-api";

type BookingFormProps = {
  service: {
    id: string;
    name: string;
    price: string;
    duration_minutes: number;
  };
};

type CreatedBooking = {
  id: string;
  status: "PENDING";
  scheduled_at: string;
  total_price: string;
  duration_minutes: number;
};

function readCreatedBooking(value: unknown): CreatedBooking {
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value) ||
    typeof value.id !== "string" ||
    !("status" in value) ||
    value.status !== "PENDING" ||
    !("scheduled_at" in value) ||
    typeof value.scheduled_at !== "string" ||
    !Number.isFinite(Date.parse(value.scheduled_at)) ||
    !("total_price" in value) ||
    typeof value.total_price !== "string" ||
    !Number.isFinite(Number(value.total_price)) ||
    !("duration_minutes" in value) ||
    typeof value.duration_minutes !== "number" ||
    !Number.isInteger(value.duration_minutes) ||
    value.duration_minutes <= 0
  ) {
    throw new Error(
      "The booking response could not be verified. " +
        "Check your booking history before submitting again.",
    );
  }

  return {
    id: value.id,
    status: value.status,
    scheduled_at: value.scheduled_at,
    total_price: value.total_price,
    duration_minutes: value.duration_minutes,
  };
}

export function BookingForm({ service }: BookingFormProps) {
  const id = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<CreatedBooking | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending || booking) return;

    const form = event.currentTarget;
    const data = new FormData(form);

    setError(null);

    let scheduledAt: string;

    try {
      scheduledAt = preferredTimeToUtc(
        String(data.get("scheduled_at") ?? ""),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Invalid booking time.",
      );
      return;
    }

    const notes = String(data.get("notes") ?? "").trim();

    if (notes.length > 2000) {
      setError("Notes must contain no more than 2,000 characters.");
      return;
    }

    setPending(true);

    try {
      const response = await postJson("/api/bookings", {
        service_id: service.id,
        scheduled_at: scheduledAt,
        notes: notes || null,
      });

      setBooking(readCreatedBooking(response));
      form.reset();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to submit your booking request.",
      );
    } finally {
      setPending(false);
    }
  }

  if (booking) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-xl font-semibold">
              Booking request submitted
            </h2>
          </CardTitle>
          <CardDescription>
            Your request is pending administrator confirmation.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <Alert role="status">
            <AlertTitle>Pending confirmation</AlertTitle>
            <AlertDescription>
              Your preferred time is not yet a confirmed reservation.
            </AlertDescription>
          </Alert>

          <dl className="grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Service</dt>
              <dd className="mt-1 font-medium">{service.name}</dd>
            </div>

            <div>
              <dt className="text-sm text-muted-foreground">Status</dt>
              <dd className="mt-1 font-medium">PENDING</dd>
            </div>

            <div>
              <dt className="text-sm text-muted-foreground">
                Preferred time — your device timezone
              </dt>
              <dd className="mt-1 font-medium">
                {new Date(booking.scheduled_at).toLocaleString()}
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

            <div>
              <dt className="text-sm text-muted-foreground">
                Booking reference
              </dt>
              <dd className="mt-1 break-all text-sm font-medium">
                {booking.id}
              </dd>
            </div>
          </dl>
<Link
  href="/bookings"
  className="mr-5 inline-block text-sm font-medium underline underline-offset-4"
>
  View my bookings
</Link>
          <Link
            href="/services"
            className="inline-block text-sm font-medium underline underline-offset-4"
          >
            Back to services
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Choose your preferred time</CardTitle>
        <CardDescription>
          Times are interpreted using your device&apos;s local timezone.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Booking request failed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <fieldset disabled={pending} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor={`${id}-scheduled-at`}>
                Preferred date and time
              </Label>
              <Input
                id={`${id}-scheduled-at`}
                name="scheduled_at"
                type="datetime-local"
                step={60}
                aria-describedby={`${id}-time-help`}
                required
              />
              <p
                id={`${id}-time-help`}
                className="text-sm text-muted-foreground"
              >
                Choose a future time. An administrator must confirm it.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${id}-notes`}>
                Booking details — optional
              </Label>
              <Textarea
                id={`${id}-notes`}
                name="notes"
                rows={5}
                maxLength={2000}
                placeholder="Describe the issue or any relevant details."
                aria-describedby={`${id}-notes-help`}
              />
              <p
                id={`${id}-notes-help`}
                className="text-sm text-muted-foreground"
              >
                Maximum 2,000 characters. Do not include passwords or
                sensitive account information.
              </p>
            </div>

            <Alert>
              <AlertTitle>Service summary</AlertTitle>
              <AlertDescription>
                Current price: {Number(service.price).toFixed(2)}.
                Estimated duration: {service.duration_minutes} minutes.
                The booking records the service values at submission time.
              </AlertDescription>
            </Alert>

            <Button
              type="submit"
              disabled={pending}
              aria-busy={pending}
              className="w-full sm:w-auto"
            >
              {pending ? "Submitting request..." : "Submit booking request"}
            </Button>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}