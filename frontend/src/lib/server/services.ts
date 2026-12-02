import "server-only";

import { ApiError } from "@/lib/server/auth";
import { authenticatedBackendJson } from "@/lib/server/session";

export type Service = {
  id: string;
  name: string;
  description: string;
  price: string;
  duration_minutes: number;
  is_active: boolean;
};

export type ServiceList = {
  items: Service[];
  total: number;
  limit: number;
  offset: number;
};

export function isService(value: unknown): value is Service {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "description" in value &&
    typeof value.description === "string" &&
    "price" in value &&
    typeof value.price === "string" &&
    Number.isFinite(Number(value.price)) &&
    "duration_minutes" in value &&
    typeof value.duration_minutes === "number" &&
    Number.isInteger(value.duration_minutes) &&
    value.duration_minutes > 0 &&
    "is_active" in value &&
    typeof value.is_active === "boolean"
  );
}

export async function getServices(
  query: URLSearchParams,
): Promise<ServiceList> {
    
  // Customer-facing catalog always requests active services,
  // including when an admin visits it.
  const params = new URLSearchParams(query);
  params.set("is_active", "true");

  const data = await authenticatedBackendJson(
    `/api/v1/services?${params.toString()}`,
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
    !("offset" in data) ||
    typeof data.offset !== "number"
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

export async function getService(
  serviceId: string,
): Promise<Service | null> {
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(serviceId)) {
    return null;
  }

  let data: unknown;

  try {
    data = await authenticatedBackendJson(
      `/api/v1/services/${encodeURIComponent(serviceId)}`,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }

    throw error;
  }

  if (!isService(data)) {
    throw new ApiError(502, "Invalid backend service response");
  }

  return data;
}