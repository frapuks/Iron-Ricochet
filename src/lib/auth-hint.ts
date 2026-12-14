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

export type ChangeEmailMissing = "newEmail" | "currentPassword";
export type ChangePasswordMissing = "currentPassword" | "newPassword";

/** What is still missing before the change-email form can be submitted, in display order. */
export function changeEmailMissing(state: { emailOk: boolean; passwordOk: boolean }): ChangeEmailMissing[] {
  const missing: ChangeEmailMissing[] = [];
  if (!state.emailOk) missing.push("newEmail");
  if (!state.passwordOk) missing.push("currentPassword");
  return missing;
}

/** What is still missing before the change-password form can be submitted, in display order. */
export function changePasswordMissing(state: { currentOk: boolean; newOk: boolean }): ChangePasswordMissing[] {
  const missing: ChangePasswordMissing[] = [];
  if (!state.currentOk) missing.push("currentPassword");
  if (!state.newOk) missing.push("newPassword");
  return missing;
}

export type DeleteAccountMissing = "deleteMode" | "deletePassword";

/** What is still missing before the account can be deleted, in display order. */
export function deleteAccountMissing(state: { modeOk: boolean; passwordOk: boolean }): DeleteAccountMissing[] {
  const missing: DeleteAccountMissing[] = [];
  if (!state.modeOk) missing.push("deleteMode");
  if (!state.passwordOk) missing.push("deletePassword");
  return missing;
}
