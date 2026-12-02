import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  ApiError,
  backendJson,
  SESSION_COOKIE,
} from "@/lib/server/auth";

export type SessionUser = {
  id: string;
  email: string;
  full_name: string;
  role: "CUSTOMER" | "ADMIN";
};

export async function requireUser(): Promise<SessionUser> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (!token) {
    redirect("/login");
  }

  let data: unknown;

  try {
    data = await backendJson("/api/v1/auth/me", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect("/login");
    }

    throw error;
  }

  if (
    typeof data !== "object" ||
    data === null ||
    !("id" in data) ||
    typeof data.id !== "string" ||
    !("email" in data) ||
    typeof data.email !== "string" ||
    !("full_name" in data) ||
    typeof data.full_name !== "string" ||
    !("role" in data) ||
    (data.role !== "CUSTOMER" && data.role !== "ADMIN")
  ) {
    throw new ApiError(502, "Invalid backend profile response");
  }

  return {
    id: data.id,
    email: data.email,
    full_name: data.full_name,
    role: data.role,
  };
}

export async function authenticatedBackendJson(
  path: string,
  init: RequestInit = {},
): Promise<unknown> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (!token) {
    redirect("/login");
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);

  try {
    return await backendJson(path, {
      ...init,
      headers,
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect("/login");
    }

    throw error;
  }
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();

  if (user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  return user;
}