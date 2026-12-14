import { z } from "zod";
import { claimInputSchema } from "./story-input";

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const EMAIL_MAX = 254;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX)
  .pipe(z.email("auth.errors.emailInvalid"));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, "auth.errors.passwordTooShort")
  .max(PASSWORD_MAX, "auth.errors.passwordTooLong");

export const loginInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX),
});

export const signupInputSchema = z.object({
  pseudonym: claimInputSchema.shape.pseudonym,
  email: emailSchema,
  password: passwordSchema,
  ageConfirmed: z.literal(true),
  termsAccepted: z.literal(true),
});

/** Signup from the confirmation screen: the pseudonym and age come from the claim just made. */
export const thanksSignupInputSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  termsAccepted: z.literal(true),
});

export type LoginInput = z.input<typeof loginInputSchema>;
export type LoginData = z.output<typeof loginInputSchema>;
export type SignupInput = z.input<typeof signupInputSchema>;
export type SignupData = z.output<typeof signupInputSchema>;
export type ThanksSignupInput = z.input<typeof thanksSignupInputSchema>;

export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
  newPassword: passwordSchema,
});

export type ChangeEmailInput = z.input<typeof changeEmailSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

export const deleteAccountSchema = z.object({
  mode: z.enum(["erase", "keepAnonymous"]),
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
});

export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;
