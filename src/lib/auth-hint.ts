export type LoginMissing = "email" | "password";
export type SignupMissing = "pseudonym" | "email" | "password" | "age" | "terms";

/** What is still missing before the login form can be submitted, in display order. */
export function loginMissing(state: { emailOk: boolean; passwordOk: boolean }): LoginMissing[] {
  const missing: LoginMissing[] = [];
  if (!state.emailOk) missing.push("email");
  if (!state.passwordOk) missing.push("password");
  return missing;
}

/** What is still missing before the signup form can be submitted, in display order. */
export function signupMissing(state: {
  pseudonymOk: boolean;
  emailOk: boolean;
  passwordOk: boolean;
  ageOk: boolean;
  termsOk: boolean;
}): SignupMissing[] {
  const missing: SignupMissing[] = [];
  if (!state.pseudonymOk) missing.push("pseudonym");
  if (!state.emailOk) missing.push("email");
  if (!state.passwordOk) missing.push("password");
  if (!state.ageOk) missing.push("age");
  if (!state.termsOk) missing.push("terms");
  return missing;
}
