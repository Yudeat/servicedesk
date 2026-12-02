import "server-only";

import {
  isBooking,
  type BookingList,
} from "@/lib/booking-types";
import { ApiError } from "@/lib/server/auth";
import { authenticatedBackendJson } from "@/lib/server/session";

function parseBookingList(data: unknown): BookingList {
  if (
    typeof data !== "object" ||
    data === null ||
    !("items" in data) ||
    !Array.isArray(data.items) ||
    !data.items.every(isBooking) ||
    !("total" in data) ||
    typeof data.total !== "number" ||
    !Number.isInteger(data.total) ||
    data.total < 0 ||
    !("limit" in data) ||
    typeof data.limit !== "number" ||
    !Number.isInteger(data.limit) ||
    data.limit < 1 ||
    !("offset" in data) ||
    typeof data.offset !== "number" ||
    !Number.isInteger(data.offset) ||
    data.offset < 0
  ) {
    throw new ApiError(502, "Invalid backend booking response");
  }

  return {
    items: data.items,
    total: data.total,
    limit: data.limit,
    offset: data.offset,
  };
}

export async function getCustomerBookings(
  query: URLSearchParams,
): Promise<BookingList> {
  const data = await authenticatedBackendJson(
    `/api/v1/bookings?${query.toString()}`,
  );

  return parseBookingList(data);
}

export async function getAdminBookings(
  query: URLSearchParams,
): Promise<BookingList> {
  const data = await authenticatedBackendJson(
    `/api/v1/admin/bookings?${query.toString()}`,
  );

  return parseBookingList(data);
}