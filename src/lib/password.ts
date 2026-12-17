/**
 * Password rules for portal logins. Kept deliberately simple so craftsmen can
 * follow them on a phone: length is what matters, no character-class rules.
 */
export const PASSWORD_MIN_LENGTH = 10;
/** bcrypt (Supabase Auth) only looks at the first 72 bytes. */
export const PASSWORD_MAX_BYTES = 72;

const COMMON = new Set([
  "1234567890",
  "0123456789",
  "12345678910",
  "1234567890a",
  "passwort123",
  "password123",
  "passwort1234",
  "password1234",
  "qwertzuiop",
  "qwertyuiop",
  "adovation1",
  "adovation123",
  "kundenportal",
]);

/** Returns a German error message, or null if the password is acceptable. */
export function passwordProblem(password: string, email?: string | null): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Das Passwort muss mindestens ${PASSWORD_MIN_LENGTH} Zeichen lang sein.`;
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return "Das Passwort ist zu lang. Bitte höchstens 72 Zeichen verwenden.";
  }
  const lower = password.toLowerCase();
  if (new Set(lower).size < 4 || COMMON.has(lower)) {
    return "Dieses Passwort ist zu leicht zu erraten. Bitte wählen Sie ein anderes.";
  }
  const name = email?.toLowerCase().split("@")[0] ?? "";
  if (name.length >= 4 && lower.includes(name) && lower.length < 20) {
    return "Das Passwort darf nicht Ihre E-Mail-Adresse enthalten.";
  }
  return null;
}

/**
 * Flags kept in the Supabase user metadata. Supabase does not tell the app whether
 * a user has a password, so the portal records it when one is set.
 */
export const PASSWORD_SET_FLAG = "password_set";
export const PASSWORD_PROMPT_SKIPPED_FLAG = "password_prompt_skipped";

/** After a login by e-mail link: ask for a password unless one exists or the user said "later". */
export function shouldAskForPassword(metadata: Record<string, unknown> | null | undefined): boolean {
  return metadata?.[PASSWORD_SET_FLAG] !== true && metadata?.[PASSWORD_PROMPT_SKIPPED_FLAG] !== true;
}
