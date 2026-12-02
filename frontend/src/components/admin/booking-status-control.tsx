"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  ADMIN_BOOKING_TRANSITIONS,
  isBooking,
  isBookingStatus,
  type BookingStatus,
} from "@/lib/booking-types";
import { patchJson } from "@/lib/client-api";

type BookingStatusControlProps = {
  bookingId: string;
  currentStatus: BookingStatus;
};

const ACTION_LABELS: Record<BookingStatus, string> = {
  PENDING: "Set pending",
  CONFIRMED: "Confirm booking",
  IN_PROGRESS: "Start work",
  COMPLETED: "Complete booking",
  CANCELLED: "Cancel booking",
};

export function BookingStatusControl({
  bookingId,
  currentStatus,
}: BookingStatusControlProps) {
  const router = useRouter();
  const id = useId();
  const options = ADMIN_BOOKING_TRANSITIONS[currentStatus];

  const [target, setTarget] = useState<BookingStatus | "">("");
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function requestConfirmation() {
    if (!target || !options.includes(target)) {
      setError("Choose an allowed next status.");
      return;
    }

    setError(null);
    setConfirming(true);
  }

  async function applyTransition() {
    if (pending || updated) return;

    if (!target || !options.includes(target)) {
      setError("Choose an allowed next status.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await patchJson(
        `/api/admin/bookings/${encodeURIComponent(bookingId)}/status`,
        { status: target },
      );

      if (
        !isBooking(response) ||
        response.id !== bookingId ||
        response.status !== target
      ) {
        throw new Error(
          "The status change could not be verified. " +
            "Refresh bookings before trying again.",
        );
      }

      setUpdated(true);
      setConfirming(false);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update this booking.",
      );
    } finally {
      setPending(false);
    }
  }

  if (options.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        This booking is terminal. No further status changes are allowed.
      </p>
    );
  }

  if (updated) {
    return (
      <p role="status" className="text-sm font-medium">
        Status updated. Refreshing booking information...
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Status update failed</AlertTitle>
          <AlertDescription>
            {error}
            <span className="mt-2 block">
              Another action may have changed the booking. Refresh before
              retrying.
            </span>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full space-y-2 sm:w-64">
          <Label htmlFor={`${id}-next-status`}>
            Next status
          </Label>

          <select
            id={`${id}-next-status`}
            value={target}
            disabled={pending || confirming}
            onChange={(event) => {
              const value = event.target.value;
              setTarget(isBookingStatus(value) ? value : "");
              setConfirming(false);
              setError(null);
            }}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Choose an action</option>
            {options.map((status) => (
              <option key={status} value={status}>
                {ACTION_LABELS[status]}
              </option>
            ))}
          </select>
        </div>

        {!confirming && (
          <Button
            type="button"
            disabled={!target || pending}
            onClick={requestConfirmation}
          >
            Review change
          </Button>
        )}

        {error && (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setConfirming(false);
              setTarget("");
              setError(null);
              router.refresh();
            }}
          >
            Refresh bookings
          </Button>
        )}
      </div>

      {confirming && target && (
        <div
          role="group"
          aria-label="Confirm booking status change"
          className="space-y-3 rounded-lg border p-4"
        >
          <p className="text-sm font-medium">
            Change {currentStatus.replaceAll("_", " ")} to{" "}
            {target.replaceAll("_", " ")}?
          </p>

          {(target === "CANCELLED" || target === "COMPLETED") && (
            <p className="text-sm text-muted-foreground">
              This makes the booking terminal and cannot be undone.
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant={target === "CANCELLED" ? "destructive" : "default"}
              disabled={pending}
              aria-busy={pending}
              onClick={applyTransition}
            >
              {pending ? "Updating..." : ACTION_LABELS[target]}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setConfirming(false);
                setError(null);
              }}
            >
              Keep current status
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}