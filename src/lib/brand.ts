/**
 * Product name in one place. For a rename also change src/components/logo.tsx,
 * the icons in src/app/ and the auth mails (supabase/templates, supabase/config.jsonc).
 */
export const BRAND = {
  name: "Adovation Kundenportal",
  description: "Alle Anfragen Ihrer Landingpages an einem Ort.",
} as const;

/** Browser tab title: "Leads · Adovation Kundenportal". */
export const pageTitle = (title: string) => `${title} · ${BRAND.name}`;
