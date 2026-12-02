export const BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export type Booking = {
  id: string;
  customer_id: string;
  service_id: string;
  scheduled_at: string;
  notes: string | null;
  status: BookingStatus;
  total_price: string;
  duration_minutes: number;
  created_at: string;
  updated_at: string;
};

export type BookingList = {
  items: Booking[];
  total: number;
  limit: number;
  offset: number;
};

export function isBookingStatus(value: unknown): value is BookingStatus {
  return (
    typeof value === "string" &&
    BOOKING_STATUSES.some((status) => status === value)
  );
}

function isDateString(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Number.isFinite(Date.parse(value))
  );
}

export function isBooking(value: unknown): value is Booking {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "customer_id" in value &&
    typeof value.customer_id === "string" &&
    "service_id" in value &&
    typeof value.service_id === "string" &&
    "scheduled_at" in value &&
    isDateString(value.scheduled_at) &&
    "notes" in value &&
    (value.notes === null || typeof value.notes === "string") &&
    "status" in value &&
    isBookingStatus(value.status) &&
    "total_price" in value &&
    typeof value.total_price === "string" &&
    Number.isFinite(Number(value.total_price)) &&
    Number(value.total_price) >= 0 &&
    "duration_minutes" in value &&
    typeof value.duration_minutes === "number" &&
    Number.isInteger(value.duration_minutes) &&
    value.duration_minutes > 0 &&
    "created_at" in value &&
    isDateString(value.created_at) &&
    "updated_at" in value &&
    isDateString(value.updated_at)
  );
}

export function formatBookingTime(value: string): string {
  return (
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(new Date(value)) + " UTC"
  );
}
export const ADMIN_BOOKING_TRANSITIONS: Record<
  BookingStatus,
  readonly BookingStatus[]
> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};