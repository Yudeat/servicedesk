import type { Metadata } from "next";
import Link from "next/link";

import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: "Create account | ServiceDesk",
};

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-muted/30 px-4 py-12">
      <Link href="/" className="text-2xl font-semibold tracking-tight">
        ServiceDesk
      </Link>
      <AuthForm mode="register" />
    </main>
  );
}
