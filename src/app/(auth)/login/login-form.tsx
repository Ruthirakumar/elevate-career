"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Backpack, UserRound } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import { logIn } from "../actions";

export function LoginForm() {
  const [mode, setMode] = useState<"parent" | "child">("parent");
  const [state, action] = useActionState<FormState, FormData>(logIn, {});
  const linkError = useSearchParams().get("error") === "link";

  return (
    <div className="space-y-5">
      <Tabs value={mode} onValueChange={(v) => setMode(v as "parent" | "child")}>
        <TabsList className="grid h-11 w-full grid-cols-2">
          <TabsTrigger value="parent" className="gap-2">
            <UserRound className="size-4" aria-hidden /> Parent
          </TabsTrigger>
          <TabsTrigger value="child" className="gap-2">
            <Backpack className="size-4" aria-hidden /> Child
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {linkError && !state.message && (
        <FormMessage>That link has expired or was already used. Please log in, or sign up again.</FormMessage>
      )}
      {state.message && <FormMessage>{state.message}</FormMessage>}

      <form action={action} className="space-y-4" key={mode} noValidate>
        <input type="hidden" name="mode" value={mode} />
        {mode === "parent" ? (
          <FormField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.values?.email}
            error={state.fieldErrors?.email}
          />
        ) : (
          <FormField
            id="username"
            label="Username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            hint="Your parent set this up for you."
            defaultValue={state.values?.username}
            error={state.fieldErrors?.username}
          />
        )}
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          error={state.fieldErrors?.password}
        />
        <SubmitButton size="lg" className="w-full" pendingText="Logging in…">
          Log in
        </SubmitButton>
        {mode === "child" && (
          <p className="text-center text-xs text-muted-foreground">
            Forgotten your password? Ask your parent to reset it from their dashboard.
          </p>
        )}
      </form>
    </div>
  );
}
