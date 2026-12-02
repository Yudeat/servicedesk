import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  ApiError,
  backendJson,
  clearSessionCookie,
  handleAuthRequest,
  jsonResponse,
  SESSION_COOKIE,
} from "@/lib/server/auth";



export async function GET() {
    await connection();
  return handleAuthRequest(async () => {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;

    if (!token) {
      throw new ApiError(401, "Authentication required");
    }

    try {
      const profile = await backendJson("/api/v1/auth/me", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      return jsonResponse({ user: profile });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearSessionCookie();
      }

      throw error;
    }
  });
}