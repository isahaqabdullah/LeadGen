"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

import { Button, Panel } from "@/components/ui-kit";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("changeme123");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <Panel className="w-full max-w-md space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-clay">Internal access</p>
        <h1 className="font-display text-3xl">Leadgen outbound desk</h1>
        <p className="text-sm text-ink/70">Review sourced leads, inspect inference quality, and only push approved prospects into Smartlead.</p>
      </div>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError(null);

          const result = await signIn("credentials", {
            email,
            password,
            redirect: false
          });

          if (result?.error) {
            setError("Invalid email or password.");
            setPending(false);
            return;
          }

          router.push("/leads");
          router.refresh();
        }}
      >
        <label className="block space-y-2 text-sm font-medium">
          <span>Email</span>
          <input
            className="h-11 w-full rounded-2xl border border-border bg-white px-4 outline-none ring-0 transition focus:border-ink"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
          />
        </label>
        <label className="block space-y-2 text-sm font-medium">
          <span>Password</span>
          <input
            className="h-11 w-full rounded-2xl border border-border bg-white px-4 outline-none ring-0 transition focus:border-ink"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            type="password"
          />
        </label>
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        <Button className="w-full" disabled={pending} type="submit">
          {pending ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </Panel>
  );
}
