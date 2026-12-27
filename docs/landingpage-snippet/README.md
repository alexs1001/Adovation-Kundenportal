# Landingpage-Snippet

Kopiervorlage für eine Kunden-Landingpage (Next.js App Router), die Leads an das Portal schickt. Die Dateien gehören **nicht** zu diesem Repo, sondern werden in das Landingpage-Projekt kopiert.

| Datei                                | Zweck                                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `app/api/lead/route.ts`              | Server-Route der Landingpage. Hält den API-Schlüssel, leitet an das Portal weiter, schickt bei Ausfall eine Notfall-Mail. |
| `lib/attribution.ts`                 | Merkt sich UTM-Parameter und `gclid` beim ersten Seitenaufruf.                                                            |
| `lib/submit-lead.ts`                 | Schickt das Formular an `/api/lead`.                                                                                      |
| `components/attribution-tracker.tsx` | Einbinden im Layout, damit die Herkunft erfasst wird.                                                                     |
| `components/lead-form.tsx`           | Beispiel-Formular (Felder des Pilotkunden).                                                                               |

Einfacher ist meist die fertige Anleitung für Claude, die das Portal auf der Seite jeder Landingpage zum Kopieren anbietet. Dieses Beispiel zeigt denselben Ablauf als Code.

Umgebungsvariablen der Landingpage (in Vercel setzen, nie im Code):

```
PORTAL_URL=https://portal.adovation.de
PORTAL_API_KEY=adv_live_…            # im Portal auf der Seite der Landingpage, Schritt 2
RESEND_API_KEY=re_…                  # für die Notfall-Mail
LEAD_FALLBACK_EMAIL=leads@adovation.de
LEAD_FALLBACK_FROM="Landingpage <noreply@adovation.de>"
```

Ablauf und Checkliste: [`docs/onboarding-neuer-kunde.md`](../onboarding-neuer-kunde.md).
