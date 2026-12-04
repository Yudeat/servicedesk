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

export async function POST(request: Request) {
  return handleAuthRequest(async () => {
    requireSafeMutation(request);

    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;

    if (!token) {
      throw new ApiError(401, "Your session expired. Sign in again.");
    }

    const payload = await readJson(request);

    try {
      const booking = await backendJson("/api/v1/bookings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      return jsonResponse(booking, 201);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearSessionCookie();
      }

      throw error;
    }
  });
}
