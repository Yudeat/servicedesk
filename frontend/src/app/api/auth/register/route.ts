import {
  backendJson,
  handleAuthRequest,
  jsonResponse,
  readJson,
  requireSafeMutation,
} from "@/lib/server/auth";

export async function POST(request: Request) {
  return handleAuthRequest(async () => {
    requireSafeMutation(request);

    const payload = await readJson(request);
    const user = await backendJson("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    return jsonResponse({ user }, 201);
  });
}
