import { Card, Page, PageHeader } from "@/components/ui";
import { isAdmin, requireSession } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { formatDateTime } from "@/lib/format";
import { pushKeysOrNull } from "@/lib/push/config";
import { listPushDevices } from "@/lib/push/devices";
import { PushSetup } from "./push-setup";
import { RemoveDeviceButton } from "./remove-device-button";

export const metadata = { title: pageTitle("Push aufs Handy") };

export default async function PhonePage() {
  const session = await requireSession();
  const keys = pushKeysOrNull();
  const devices = await listPushDevices();
  const current = devices.find((d) => d.current) ?? null;
  const others = devices.filter((d) => !d.current);

  return (
    <Page className="max-w-2xl space-y-5">
      <PageHeader
        title="Push aufs Handy"
        subtitle={
          isAdmin(session)
            ? "Jeder neue Lead aller Kunden meldet sich sofort auf Ihrem Handy."
            : "Jeder neue Lead meldet sich sofort auf Ihrem Handy."
        }
      />

      <Card
        title="Dieses Gerät"
        description="Die Nachricht zeigt Name, Postleitzahl und Anliegen. Ein Tipp darauf öffnet den Lead. Die E-Mail kommt weiterhin."
      >
        {session.demo ? (
          // Nothing to install or allow here: the demo ends, the permission would stay.
          <p className="bg-subtle text-muted rounded-xl px-4 py-3 text-sm leading-6">
            In Ihrem eigenen Portal schalten Sie Push hier mit einem Tipp ein. In der Demo geht das nicht.
          </p>
        ) : keys ? (
          <PushSetup
            publicKey={keys.publicKey}
            deviceId={current?.id ?? null}
            hasPassword={session.hasPassword}
          />
        ) : (
          <p className="bg-warn-soft text-warn rounded-xl px-4 py-3 text-sm">
            Push-Nachrichten sind noch nicht eingerichtet.
          </p>
        )}
      </Card>

      {others.length > 0 && (
        <Card title="Weitere Geräte" description="Hier ist Push mit Ihrem Zugang ebenfalls eingeschaltet.">
          <ul className="divide-line divide-y">
            {others.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{d.device || "Gerät"}</p>
                  <p className="text-muted text-xs">Eingeschaltet am {formatDateTime(d.createdAt)}</p>
                </div>
                <RemoveDeviceButton id={d.id} name={d.device || "Gerät"} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
