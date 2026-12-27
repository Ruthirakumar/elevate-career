import { z } from "zod";

const password = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use 72 characters or fewer.");

const displayName = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(50, "Use 50 characters or fewer.");

export const parentSignUpSchema = z.object({
  displayName,
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  password,
  consent: z.literal("on", { error: "Please confirm to continue." }),
});

export const parentLogInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  password: z.string().min(1, "Enter your password."),
});

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, "3–20 characters: letters, numbers or _ only.");

export const childLogInSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1, "Enter your password."),
});

export const createChildSchema = z.object({
  displayName: displayName.max(30, "Use 30 characters or fewer."),
  username: usernameSchema,
  password,
  yearGroup: z.coerce.number().int().min(3, "Choose a year group.").max(6, "Choose a year group."),
  targetRegion: z.string().trim().max(60, "Use 60 characters or fewer.").optional().default(""),
});

export const resetChildPasswordSchema = z.object({
  childId: z.uuid(),
  password,
});

/** Shape returned by form server actions (consumed by useActionState). */
export type FormState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
};

export function fieldErrorsOf(error: z.ZodError): FormState["fieldErrors"] {
  return z.flattenError(error).fieldErrors as FormState["fieldErrors"];
}
