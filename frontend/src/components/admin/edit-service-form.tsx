"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { patchJson } from "@/lib/client-api";

type EditableService = {
  id: string;
  name: string;
  description: string;
  price: string;
  duration_minutes: number;
  is_active: boolean;
};

type ServiceChanges = {
  name?: string;
  description?: string;
  price?: string;
  duration_minutes?: number;
  is_active?: boolean;
};

type EditServiceFormProps = {
  service: EditableService;
};

function readSavedService(
  value: unknown,
  expectedId: string,
): EditableService {
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value) ||
    value.id !== expectedId ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !("description" in value) ||
    typeof value.description !== "string" ||
    !("price" in value) ||
    typeof value.price !== "string" ||
    !Number.isFinite(Number(value.price)) ||
    Number(value.price) < 0 ||
    !("duration_minutes" in value) ||
    typeof value.duration_minutes !== "number" ||
    !Number.isInteger(value.duration_minutes) ||
    value.duration_minutes <= 0 ||
    !("is_active" in value) ||
    typeof value.is_active !== "boolean"
  ) {
    throw new Error(
      "The update response could not be verified. " +
        "Refresh the catalog before retrying.",
    );
  }

  return {
    id: value.id,
    name: value.name,
    description: value.description,
    price: value.price,
    duration_minutes: value.duration_minutes,
    is_active: value.is_active,
  };
}

export function EditServiceForm({ service }: EditServiceFormProps) {
  const router = useRouter();
  const id = useId();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmation, setConfirmation] =
    useState<ServiceChanges | null>(null);
  const [saved, setSaved] = useState<EditableService | null>(null);

  async function saveChanges(changes: ServiceChanges) {
    if (pending || saved) return;

    setPending(true);
    setError(null);
    setNotice(null);

    try {
      const response = await patchJson(
        `/api/admin/services/${encodeURIComponent(service.id)}`,
        changes,
      );

      setSaved(readSavedService(response, service.id));
      setConfirmation(null);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update this service.",
      );
    } finally {
      setPending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending || saved || confirmation) return;

    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const price = String(data.get("price") ?? "").trim();
    const rawDuration =
      String(data.get("duration_minutes") ?? "").trim();
    const duration = Number(rawDuration);
    const isActive = data.get("is_active") === "on";

    setError(null);
    setNotice(null);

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

    const changes: ServiceChanges = {};

    if (name !== service.name) {
      changes.name = name;
    }

    if (description !== service.description) {
      changes.description = description;
    }

    if (price !== service.price) {
      changes.price = price;
    }

    if (duration !== service.duration_minutes) {
      changes.duration_minutes = duration;
    }

    if (isActive !== service.is_active) {
      changes.is_active = isActive;
    }

    if (Object.keys(changes).length === 0) {
      setNotice("No changes to save.");
      return;
    }

    if (service.is_active && changes.is_active === false) {
      setConfirmation(changes);
      return;
    }

    await saveChanges(changes);
  }

  if (saved) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Service updated</CardTitle>
          <CardDescription>
            Existing bookings retain their booked price and duration.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <Alert role="status">
            <AlertTitle>{saved.name}</AlertTitle>
            <AlertDescription>
              {saved.is_active
                ? "The service is accepting new booking requests."
                : "The service is inactive and does not accept new requests."}
            </AlertDescription>
          </Alert>

          <dl className="grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Price</dt>
              <dd className="mt-1 font-medium">
                {Number(saved.price).toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">
                Duration
              </dt>
              <dd className="mt-1 font-medium">
                {saved.duration_minutes} minutes
              </dd>
            </div>
          </dl>

          <Link
            href="/admin/services"
            className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Back to service management
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Service information</CardTitle>
        <CardDescription>
          Update details or change whether the service accepts new requests.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Service update failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {notice && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <fieldset
            disabled={pending || confirmation !== null}
            className="space-y-6"
          >
            <div className="space-y-2">
              <Label htmlFor={`${id}-name`}>Service name</Label>
              <Input
                id={`${id}-name`}
                name="name"
                defaultValue={service.name}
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
                defaultValue={service.description}
                rows={5}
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
                  defaultValue={service.price}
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
                  defaultValue={service.duration_minutes}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <input
                  id={`${id}-active`}
                  name="is_active"
                  type="checkbox"
                  defaultChecked={service.is_active}
                  className="h-4 w-4"
                />
                <Label htmlFor={`${id}-active`}>
                  Accept new booking requests
                </Label>
              </div>
              <p className="text-sm text-muted-foreground">
                Uncheck to deactivate. Existing bookings remain available.
              </p>
            </div>

            <Button
              type="submit"
              disabled={pending || confirmation !== null}
              aria-busy={pending}
              className="w-full sm:w-auto"
            >
              {pending ? "Saving..." : "Save changes"}
            </Button>
          </fieldset>
        </form>

        {confirmation && (
          <div
            role="group"
            aria-label="Confirm service deactivation"
            className="space-y-4 rounded-lg border p-4"
          >
            <div className="space-y-2">
              <h2 className="font-semibold">Deactivate this service?</h2>
              <p className="text-sm text-muted-foreground">
                Customers will no longer see it in the available catalog
                or create new bookings for it. Existing bookings remain
                unchanged. Any other changes in this form will also be saved.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="destructive"
                disabled={pending}
                aria-busy={pending}
                onClick={() => saveChanges(confirmation)}
              >
                {pending ? "Saving..." : "Confirm deactivation"}
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setConfirmation(null);
                  setError(null);
                }}
              >
                Back to editing
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}