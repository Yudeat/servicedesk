import { cookies } from "next/headers";

import {
  ApiError,
  backendJson,
  clearSessionCookie,
  handleAuthRequest,
  jsonResponse,
  readJson,
  requireSafeMutation,
  SESSION_COOKIE,
} from "@/lib/server/auth";

type RouteContext = {
  params: Promise<{ bookingId: string }>;
};

export async function PATCH(
  request: Request,
  { params }: RouteContext,
) {
  return handleAuthRequest(async () => {
    requireSafeMutation(request);

    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;

    if (!token) {
      throw new ApiError(401, "Your session expired. Sign in again.");
    }

    const { bookingId } = await params;
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(bookingId)) {
      throw new ApiError(422, "Invalid booking reference.");
    }

    const payload = await readJson(request);

    try {
      const booking = await backendJson(
        `/api/v1/bookings/${encodeURIComponent(bookingId)}/status`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      );

      return jsonResponse(booking);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearSessionCookie();
      }

      throw error;
    }
  });
}