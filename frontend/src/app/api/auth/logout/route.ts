import {
  clearSessionCookie,
  handleAuthRequest,
  jsonResponse,
  requireSafeMutation,
} from "@/lib/server/auth";

export async function POST(request: Request) {
  return handleAuthRequest(async () => {
    requireSafeMutation(request);
    await clearSessionCookie();

    return jsonResponse({ message: "Logged out" });
  });
}
