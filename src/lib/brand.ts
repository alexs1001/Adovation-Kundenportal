/**
 * Product name in one place. For a rename also change src/components/logo.tsx,
 * the icons in src/app/ and the auth mails (supabase/templates, supabase/config.jsonc).
 */
export const BRAND = {
  name: "LeadWon",
  byline: "by Adovation Performance Marketing",
  description: "Alle Anfragen Ihrer Landingpages an einem Ort.",
} as const;

/** Browser tab title: "Leads · LeadWon". */
export const pageTitle = (title: string) => `${title} · ${BRAND.name}`;
