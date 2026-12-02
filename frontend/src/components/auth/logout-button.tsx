"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/client-api";

export function LogoutButton() {
  const router = useRouter();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    if (pending) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      await postJson("/api/auth/logout", {});

      router.replace("/login");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to sign out.",
      );
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        onClick={logout}
        disabled={pending}
        aria-busy={pending}
        className="min-h-10"
      >
        {pending ? "Signing out..." : "Sign out"}
      </Button>

      {error && (
        <p
          role="alert"
          className="max-w-xs break-words text-sm text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}