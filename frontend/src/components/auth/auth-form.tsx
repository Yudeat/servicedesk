"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { postJson } from "@/lib/client-api";

type AuthFormProps = {
  mode: "login" | "register";
};

export function AuthForm({ mode }: AuthFormProps) {
  const id = useId();
  const isRegister = mode === "register";

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);
const router = useRouter();
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const fullName = String(data.get("full_name") ?? "").trim();
    const confirmation = String(data.get("confirmation") ?? "");

    setError(null);

    if (isRegister && !fullName) {
      setError("Enter your full name.");
      return;
    }

    if (isRegister && password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);

    try {
      const payload = isRegister
        ? {
            email,
            full_name: fullName,
            password,
          }
        : {
            email,
            password,
          };

      await postJson(`/api/auth/${mode}`, payload);

      // Clear password inputs after a successful request.
      form.reset();

      if (isRegister) {
        setRegistered(true);
      } else {
        // Full navigation discards stale client-side authenticated UI.
      router.replace("/dashboard");
router.refresh();
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Something went wrong.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">
          {isRegister ? "Create your account" : "Welcome back"}
        </CardTitle>
        <CardDescription>
          {isRegister
            ? "Register to request services and manage your bookings."
            : "Sign in to manage your ServiceDesk account."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {registered ? (
          <Alert role="status">
            <AlertTitle>Account created</AlertTitle>
            <AlertDescription>
              Your customer account is ready. Sign in to continue.
            </AlertDescription>
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertTitle>
                  {isRegister ? "Registration failed" : "Sign-in failed"}
                </AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <fieldset disabled={pending} className="space-y-5">
              {isRegister && (
                <div className="space-y-2">
                  <Label htmlFor={`${id}-name`}>Full name</Label>
                  <Input
                    id={`${id}-name`}
                    name="full_name"
                    autoComplete="name"
                    placeholder="Your full name"
                    minLength={1}
                    maxLength={120}
                    required
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor={`${id}-email`}>Email</Label>
                <Input
                  id={`${id}-email`}
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={`${id}-password`}>Password</Label>
                <Input
                  id={`${id}-password`}
                  name="password"
                  type="password"
                  autoComplete={
                    isRegister ? "new-password" : "current-password"
                  }
                  minLength={isRegister ? 12 : 1}
                  maxLength={128}
                  aria-describedby={
                    isRegister ? `${id}-password-help` : undefined
                  }
                  required
                />

                {isRegister && (
                  <p
                    id={`${id}-password-help`}
                    className="text-sm text-muted-foreground"
                  >
                    Use at least 12 characters.
                  </p>
                )}
              </div>

              {isRegister && (
                <div className="space-y-2">
                  <Label htmlFor={`${id}-confirmation`}>
                    Confirm password
                  </Label>
                  <Input
                    id={`${id}-confirmation`}
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                  />
                </div>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={pending}
                aria-busy={pending}
              >
                {pending
                  ? isRegister
                    ? "Creating account..."
                    : "Signing in..."
                  : isRegister
                    ? "Create account"
                    : "Sign in"}
              </Button>
            </fieldset>
          </form>
        )}
      </CardContent>

      <CardFooter className="justify-center text-sm text-muted-foreground">
        {isRegister ? (
          <p>
            {registered ? "Ready to continue?" : "Already have an account?"}{" "}
            <Link
              href="/login"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        ) : (
          <p>
            New to ServiceDesk?{" "}
            <Link
              href="/register"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Create an account
            </Link>
          </p>
        )}
      </CardFooter>
    </Card>
  );
}