import { cookies } from "next/headers";

import {
  ApiError,
  backendJson,
  handleAuthRequest,
  jsonResponse,
  readJson,
  requireSafeMutation,
  SESSION_COOKIE,
  SESSION_COOKIE_OPTIONS,
} from "@/lib/server/auth";

export async function POST(request: Request) {
  return handleAuthRequest(async () => {
    requireSafeMutation(request);

    const payload = await readJson(request);
    const tokenData = await backendJson("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (
      typeof tokenData !== "object" ||
      tokenData === null ||
      !("access_token" in tokenData) ||
      typeof tokenData.access_token !== "string" ||
      !tokenData.access_token ||
      !("expires_in" in tokenData) ||
      typeof tokenData.expires_in !== "number" ||
      !Number.isInteger(tokenData.expires_in) ||
      tokenData.expires_in <= 0 ||
      tokenData.expires_in > 86_400
    ) {
      throw new ApiError(502, "Invalid backend authentication response");
    }

    const profile = await backendJson("/api/v1/auth/me", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });

    const cookieStore = await cookies();

    cookieStore.set(SESSION_COOKIE, tokenData.access_token, {
      ...SESSION_COOKIE_OPTIONS,
      maxAge: tokenData.expires_in,
    });

    return jsonResponse({ user: profile });
  });
}
