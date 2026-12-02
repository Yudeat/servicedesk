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
import { postJson } from "@/lib/client-api";

type CreatedService = {
  id: string;
  name: string;
  price: string;
  duration_minutes: number;
};

function readCreatedService(value: unknown): CreatedService {
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value) ||
    typeof value.id !== "string" ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !("price" in value) ||
    typeof value.price !== "string" ||
    !Number.isFinite(Number(value.price)) ||
    !("duration_minutes" in value) ||
    typeof value.duration_minutes !== "number" ||
    !Number.isInteger(value.duration_minutes) ||
    value.duration_minutes <= 0 ||
    !("is_active" in value) ||
    value.is_active !== true
  ) {
    throw new Error(
      "The creation response could not be verified. " +
        "Check the service catalog before submitting again.",
    );
  }

  return {
    id: value.id,
    name: value.name,
    price: value.price,
    duration_minutes: value.duration_minutes,
  };
}

export function CreateServiceForm() {
  const id = useId();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedService | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending || created) return;

    const form = event.currentTarget;
    const data = new FormData(form);

    const name = String(data.get("name") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const price = String(data.get("price") ?? "").trim();
    const rawDuration = String(data.get("duration_minutes") ?? "").trim();
    const duration = Number(rawDuration);

    setError(null);

    if (!name || name.length > 150) {
      setError("Enter a service name between 1 and 150 characters.");
      return;
    }

    if (!description) {
      setError("Enter a description.");
      return;
    }

    if (!/^\d{1,10}(\.\d{1,2})?$/.test(price)) {
      setError(
        "Enter a nonnegative price with at most 10 whole-number digits " +
          "and 2 decimal places.",
      );
      return;
    }

    if (
      !/^\d+$/.test(rawDuration) ||
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 2147483647
    ) {
      setError("Enter a positive whole-number duration in minutes.");
      return;
    }

    setPending(true);

    try {
      const response = await postJson("/api/admin/services", {
        name,
        description,
        price,
        duration_minutes: duration,
      });

      setCreated(readCreatedService(response));
      form.reset();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to create this service.",
      );
    } finally {
      setPending(false);
    }
  }

  if (created) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Service created</CardTitle>
          <CardDescription>
            The service is active and available for customer requests.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <Alert role="status">
            <AlertTitle>{created.name}</AlertTitle>
            <AlertDescription>
              Price: {Number(created.price).toFixed(2)}.
              Duration: {created.duration_minutes} minutes.
            </AlertDescription>
          </Alert>

          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Service reference
            </p>
            <p className="break-all text-sm font-medium">
              {created.id}
            </p>
          </div>

          <div className="flex flex-wrap gap-5">
            <Link
              href={`/services/${encodeURIComponent(created.id)}`}
              className="text-sm font-medium underline underline-offset-4"
            >
              View service
            </Link>

            <Link
              href="/admin"
              className="text-sm underline underline-offset-4"
            >
              Back to admin dashboard
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Service information</CardTitle>
        <CardDescription>
          New services are active immediately. Prices may be zero.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Service creation failed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <fieldset disabled={pending} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor={`${id}-name`}>Service name</Label>
              <Input
                id={`${id}-name`}
                name="name"
                placeholder="For example, Network Setup"
                minLength={1}
                maxLength={150}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${id}-description`}>Description</Label>
              <Textarea
                id={`${id}-description`}
                name="description"
                rows={5}
                placeholder="Explain what the service includes."
                required
              />
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`${id}-price`}>Price</Label>
                <Input
                  id={`${id}-price`}
                  name="price"
                  type="number"
                  min="0"
                  max="9999999999.99"
                  step="0.01"
                  placeholder="79.99"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={`${id}-duration`}>
                  Duration — minutes
                </Label>
                <Input
                  id={`${id}-duration`}
                  name="duration_minutes"
                  type="number"
                  min="1"
                  max="2147483647"
                  step="1"
                  placeholder="60"
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={pending}
              aria-busy={pending}
              className="w-full sm:w-auto"
            >
              {pending ? "Creating service..." : "Create service"}
            </Button>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}