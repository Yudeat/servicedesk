"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { isBooking } from "@/lib/booking-types";
import { postJson } from "@/lib/client-api";

type CancelBookingButtonProps = {
  bookingId: string;
};

export function CancelBookingButton({
  bookingId,
}: CancelBookingButtonProps) {
  const router = useRouter();

  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancelBooking() {
    if (pending || cancelled) return;

    setPending(true);
    setError(null);

    try {
      const response = await postJson(
        `/api/bookings/${encodeURIComponent(bookingId)}/cancel`,
        {},
      );

      if (!isBooking(response) || response.status !== "CANCELLED") {
        throw new Error(
          "Cancellation could not be verified. " +
            "Refresh your booking history before trying again.",
        );
      }

      setCancelled(true);
      setConfirming(false);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to cancel this booking.",
      );
    } finally {
      setPending(false);
    }
  }

  if (cancelled) {
    return (
      <p role="status" className="text-sm font-medium">
        Cancellation confirmed.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Cancellation failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {confirming ? (
        <div
          role="group"
          aria-label="Confirm booking cancellation"
          className="space-y-3 rounded-lg border p-4"
        >
          <p className="text-sm font-medium">
            Cancel this booking?
          </p>
          <p className="text-sm text-muted-foreground">
            This action cannot be undone.
          </p>

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              aria-busy={pending}
              onClick={cancelBooking}
            >
              {pending ? "Cancelling..." : "Confirm cancellation"}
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
              Keep booking
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setConfirming(true);
            setError(null);
          }}
        >
          Cancel booking
        </Button>
      )}
    </div>
  );
}