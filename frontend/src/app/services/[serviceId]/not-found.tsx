import Link from "next/link";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ServiceNotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-xl items-center px-4 py-10">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-semibold">Service not found</h1>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-5">
          <p className="text-muted-foreground">
            This service does not exist or is not available to your account.
          </p>

          <Link
            href="/services"
            className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Browse available services
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}