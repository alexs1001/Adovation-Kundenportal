"use client";

// Example form with the pilot client's fields. Adapt labels and options,
// but keep the `fields` keys identical to the client's field config in the portal.
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { submitLead } from "../lib/submit-lead";

export function LeadForm({ campaign }: { campaign?: string }) {
  const router = useRouter();
  const externalId = useRef<string>(crypto.randomUUID());
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const f = new FormData(event.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();

    const result = await submitLead(
      {
        name: get("name"),
        phone: get("phone"),
        email: get("email"),
        postal_code: get("postal_code"),
        fields: {
          gebaeudetyp: get("gebaeudetyp"),
          eigentum: get("eigentum"),
          problem: get("problem"),
          auftreten: get("auftreten"),
          kostenuebernahme: get("kostenuebernahme"),
        },
        website: get("website"),
      },
      externalId.current,
      campaign,
    );

    if (result.ok) {
      // The thank-you page only appears after the portal (or the fallback mail) accepted the lead.
      router.push("/danke");
      return;
    }
    setPending(false);
    setErrors(result.errors ?? {});
    setMessage(result.message);
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <input name="name" placeholder="Name" autoComplete="name" />
      <input name="phone" placeholder="Telefonnummer" type="tel" autoComplete="tel" />
      {errors.phone && <p>{errors.phone}</p>}
      <input name="email" placeholder="E-Mail" type="email" autoComplete="email" />
      {errors.email && <p>{errors.email}</p>}
      <input name="postal_code" placeholder="Postleitzahl" inputMode="numeric" autoComplete="postal-code" />
      <select name="gebaeudetyp" defaultValue="">
        <option value="" disabled>
          Gebäudetyp
        </option>
        <option>Einfamilienhaus</option>
        <option>Mehrfamilienhaus</option>
        <option>Gewerbe</option>
      </select>
      <select name="eigentum" defaultValue="">
        <option value="" disabled>
          Eigentumsverhältnis
        </option>
        <option>Eigentümer</option>
        <option>Mieter</option>
      </select>
      <input name="problem" placeholder="Problem" />
      <input name="auftreten" placeholder="Seit wann tritt das Problem auf?" />
      <input name="kostenuebernahme" placeholder="Kostenübernahme" />

      {/* Honeypot: hidden from people, bots fill it in. */}
      <div
        aria-hidden="true"
        style={{ position: "absolute", left: "-10000px", height: 0, overflow: "hidden" }}
      >
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {message && <p role="alert">{message}</p>}
      <button type="submit" disabled={pending}>
        {pending ? "Wird gesendet …" : "Anfrage senden"}
      </button>
    </form>
  );
}
