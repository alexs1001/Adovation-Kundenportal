"use client";

import Link from "next/link";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Pill, primaryButton, secondaryButton } from "@/components/ui";
import { registerDevice, removeDevice, sendTestPush } from "./actions";

type Support =
  /** Still finding out what this browser can do. */
  | "checking"
  /** iPhone or iPad in the browser: push only works once the portal is on the home screen. */
  | "install-ios"
  /** Installed on an iPhone that is too old for push (before iOS 16.4). */
  | "update-ios"
  | "unsupported"
  /** The user refused notifications; only the device settings can change that. */
  | "blocked"
  | "off"
  | "on";

function toBase64Url(buffer: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** iPads report themselves as Macs, but Macs have no touch screen. */
const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

async function detect(publicKey: string): Promise<Support> {
  const installed = window.matchMedia("(display-mode: standalone)").matches;
  if (isIos() && !installed) return "install-ios";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isIos() ? "update-ios" : "unsupported";
  }
  // Registered here already, so the later tap on the button can ask for permission right away.
  const registration = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  if (Notification.permission === "denied") return "blocked";
  const subscription = await registration.pushManager.getSubscription();
  const key = subscription?.options.applicationServerKey;
  return Notification.permission === "granted" && key && toBase64Url(key) === publicKey ? "on" : "off";
}

async function subscribe(publicKey: string): Promise<PushSubscription> {
  const registration = await navigator.serviceWorker.ready;
  // A leftover subscription may belong to an older key or login.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
}

export function PushSetup({
  publicKey,
  deviceId,
  hasPassword,
}: {
  publicKey: string;
  /** This browser's registration on the server, if any. */
  deviceId: string | null;
  hasPassword: boolean;
}) {
  const [support, setSupport] = useState<Support>("checking");
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    const check = () =>
      detect(publicKey)
        .catch((): Support => "unsupported")
        .then((result) => {
          if (active) setSupport(result);
        });
    void check();
    // Coming back from the device settings may have changed the permission.
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [publicKey]);

  const turnOn = () =>
    startTransition(async () => {
      setMessage(null);
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setSupport(permission === "denied" ? "blocked" : "off");
          return;
        }
        const subscription = await subscribe(publicKey);
        const result = await registerDevice(JSON.parse(JSON.stringify(subscription)));
        if (!result.ok) {
          setMessage({ tone: "bad", text: result.message ?? "Das hat nicht geklappt." });
          return;
        }
        setSupport("on");
      } catch {
        setMessage({
          tone: "bad",
          text: "Push konnte nicht eingeschaltet werden. Prüfen Sie die Internetverbindung und versuchen Sie es erneut.",
        });
      }
    });

  const turnOff = () =>
    startTransition(async () => {
      setMessage(null);
      const result = deviceId ? await removeDevice(deviceId) : { ok: true };
      if (!result.ok) {
        setMessage({ tone: "bad", text: result.message ?? "Das hat nicht geklappt." });
        return;
      }
      try {
        const registration = await navigator.serviceWorker.ready;
        await (await registration.pushManager.getSubscription())?.unsubscribe();
      } catch {
        // The server no longer sends to this device, which is what counts.
      }
      setSupport("off");
    });

  const test = () =>
    startTransition(async () => {
      setMessage(null);
      const result = await sendTestPush();
      setMessage(
        result.ok
          ? { tone: "ok", text: "Testnachricht verschickt. Sie erscheint in wenigen Sekunden." }
          : { tone: "bad", text: result.message ?? "Das hat nicht geklappt." },
      );
    });

  if (support === "checking") return <p className="text-muted text-sm">Einen Moment …</p>;
  if (support === "install-ios") return <IosInstallGuide hasPassword={hasPassword} />;
  if (support === "update-ios") {
    return (
      <Notice>
        Ihr iPhone braucht dafür eine neuere Version. Aktualisieren Sie es unter Einstellungen → Allgemein →
        Softwareupdate und öffnen Sie diese Seite danach noch einmal.
      </Notice>
    );
  }
  if (support === "unsupported") {
    return (
      <Notice>
        Dieser Browser kann keine Push-Nachrichten empfangen. Öffnen Sie das Portal auf dem Android-Handy in
        Chrome oder auf dem iPhone in Safari.
      </Notice>
    );
  }
  if (support === "blocked") {
    return (
      <Notice>
        Mitteilungen sind für das Portal gesperrt. Auf dem iPhone: Einstellungen → Mitteilungen → LeadWon →
        „Mitteilungen erlauben“ einschalten. In anderen Browsern: auf das Symbol links neben der Adresse
        tippen und Benachrichtigungen erlauben.
      </Notice>
    );
  }

  const on = support === "on" && deviceId !== null;
  return (
    <div className="space-y-4">
      <Pill tone={on ? "ok" : "neutral"}>
        {on ? "Auf diesem Gerät eingeschaltet" : "Auf diesem Gerät ausgeschaltet"}
      </Pill>
      <div className="flex flex-wrap gap-2">
        {on ? (
          <>
            <button type="button" onClick={test} disabled={pending} className={secondaryButton}>
              Testnachricht senden
            </button>
            <button type="button" onClick={turnOff} disabled={pending} className={secondaryButton}>
              Ausschalten
            </button>
          </>
        ) : (
          <button type="button" onClick={turnOn} disabled={pending} className={primaryButton}>
            <Icon name="bell" className="size-4" />
            {pending ? "Wird eingeschaltet …" : "Push einschalten"}
          </button>
        )}
      </div>
      {!on && (
        <p className="text-muted text-[13px] leading-5">
          Ihr Gerät fragt danach, ob LeadWon Mitteilungen senden darf. Tippen Sie auf „Erlauben“.
        </p>
      )}
      {message && (
        <p
          role={message.tone === "bad" ? "alert" : "status"}
          className={`text-sm ${message.tone === "bad" ? "text-bad" : "text-ok"}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="bg-warn-soft text-warn rounded-xl px-4 py-3 text-sm leading-6">{children}</p>;
}

function IosInstallGuide({ hasPassword }: { hasPassword: boolean }) {
  const steps: ReactNode[] = [
    <>
      Tippen Sie in Safari auf das Teilen-Symbol <ShareIcon />. Falls Sie es nicht sehen, tippen Sie zuerst
      auf die drei Punkte.
    </>,
    <>
      Wählen Sie „Zum Home-Bildschirm“ und tippen Sie auf „Hinzufügen“. Steht dort ein Schalter für die
      Web-App, lassen Sie ihn an.
    </>,
    <>
      Öffnen Sie LeadWon über das neue Symbol auf dem Home-Bildschirm. Falls nötig, melden Sie sich dort mit
      E-Mail und Passwort an.
    </>,
    <>Tippen Sie in der App oben rechts auf Ihr Konto, dann auf „Push aufs Handy“ und „Push einschalten“.</>,
  ];
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6">
        Auf dem iPhone kommen Push-Nachrichten nur an, wenn das Portal als App auf dem Home-Bildschirm liegt.
        Das dauert eine Minute:
      </p>
      {!hasPassword && (
        <Notice>
          Legen Sie vorher{" "}
          <Link href="/konto" className="font-medium underline">
            ein Passwort fest
          </Link>
          . Der Anmeldelink aus der E-Mail öffnet sich immer in Safari und nicht in der App.
        </Notice>
      )}
      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3 text-sm leading-6">
            <span
              aria-hidden
              className="bg-accent-soft text-accent-text inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
            >
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The share symbol of iOS, as it looks in Safari. */
function ShareIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="text-info inline size-5 align-text-bottom"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M10 12V2.5M7 5.500l3-3 3 3M7 8H4.500v9.500h11V8H13" />
    </svg>
  );
}
