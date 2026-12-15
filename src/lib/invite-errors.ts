/** Maps a Supabase Auth error from inviteUserByEmail to what the admin sees. */
export function inviteErrorResult(
  error: { code?: string | null; status?: number | null } | null,
): { field: "email"; message: string } | { message: string } {
  if (error?.code === "email_exists" || error?.code === "user_already_exists") {
    return { field: "email", message: "Für diese Adresse gibt es schon einen Zugang." };
  }
  if (error?.code === "over_email_send_rate_limit" || error?.status === 429) {
    return {
      message:
        "Das E-Mail-Limit ist gerade erreicht, die Einladung wurde nicht verschickt. Bitte in einer Stunde erneut versuchen.",
    };
  }
  if (error?.code === "email_address_invalid") {
    return { field: "email", message: "Diese E-Mail-Adresse wird nicht akzeptiert." };
  }
  return { message: "Einladung konnte nicht gesendet werden." };
}
