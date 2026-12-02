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
  params: Promise<{ serviceId: string }>;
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

    const { serviceId } = await params;
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(serviceId)) {
      throw new ApiError(422, "Invalid service reference.");
    }

    const payload = await readJson(request);

    try {
      const service = await backendJson(
        `/api/v1/services/${encodeURIComponent(serviceId)}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      );

      return jsonResponse(service);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearSessionCookie();
      }

      throw error;
    }
  });
}