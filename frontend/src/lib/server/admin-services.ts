import "server-only";

import { ApiError } from "@/lib/server/auth";
import {
  isService,
  type ServiceList,
} from "@/lib/server/services";
import { authenticatedBackendJson } from "@/lib/server/session";

export async function getAdminServices(
  query: URLSearchParams,
): Promise<ServiceList> {
  // Unlike the customer catalog, do not force is_active=true.
  const data = await authenticatedBackendJson(
    `/api/v1/services?${query.toString()}`,
  );

  if (
    typeof data !== "object" ||
    data === null ||
    !("items" in data) ||
    !Array.isArray(data.items) ||
    !data.items.every(isService) ||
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
    throw new ApiError(502, "Invalid backend service response");
  }

  return {
    items: data.items,
    total: data.total,
    limit: data.limit,
    offset: data.offset,
  };
}