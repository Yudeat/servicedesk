import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: unknown,
  ) {
    super(`API request failed with status ${status}`);
  }
}

export const SESSION_COOKIE =
  process.env.NODE_ENV === "production"
    ? "__Host-servicedesk_session"
    : "servicedesk_session";

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

function getBackendUrl(): string {
  const value = process.env.BACKEND_API_URL;

  if (!value) {
    throw new ApiError(500, "Server configuration unavailable");
  }

  const url = new URL(value);

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new ApiError(500, "Server configuration unavailable");
  }

  return url.origin;
}

export function requireSafeMutation(request: Request): void {
  const configuredOrigin = process.env.APP_ORIGIN;

  if (!configuredOrigin) {
    throw new ApiError(500, "Server configuration unavailable");
  }

  const expectedOrigin = new URL(configuredOrigin).origin;

  if (
    request.headers.get("origin") !== expectedOrigin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    throw new ApiError(403, "Request origin not permitted");
  }

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    throw new ApiError(415, "Content-Type must be application/json");
  }
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Invalid JSON request body");
  }
}

export async function backendJson(
  path: string,
  init: RequestInit = {},
): Promise<unknown> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

  if (init.body !== undefined && init.body !== null) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;

  try {
    response = await fetch(`${getBackendUrl()}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    const timedOut =
      error instanceof Error && error.name === "TimeoutError";

    throw new ApiError(
      timedOut ? 504 : 502,
      timedOut ? "Backend request timed out" : "Backend unavailable",
    );
  }

  let data: unknown;

  try {
    data = await response.json();
  } catch {
    throw new ApiError(502, "Invalid backend response");
  }

  if (!response.ok) {
    if (response.status >= 500) {
      throw new ApiError(502, "Backend unavailable");
    }

    const detail =
      typeof data === "object" && data !== null && "detail" in data
        ? data.detail
        : "Request failed";

    throw new ApiError(response.status, detail);
  }

  return data;
}

export function jsonResponse(
  body: unknown,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE, "", {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: 0,
  });
}

export async function handleAuthRequest(
  action: () => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse({ detail: error.detail }, error.status);
    }

    // Never log request bodies, cookies, or exception messages.
    console.error(
      "Authentication route failed:",
      error instanceof Error ? error.name : "UnknownError",
    );

    return jsonResponse({ detail: "Internal server error" }, 500);
  }
}