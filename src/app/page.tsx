import Image from "next/image";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <Image
        src="/adovation-logo.png"
        alt="adovation. Performance Marketing"
        width={1063}
        height={226}
        priority
        className="h-auto w-40"
      />
      <h1 className="mt-10 text-3xl font-semibold tracking-tight">Kundenportal</h1>
      <p className="text-muted mt-4 text-base leading-7">
        Hier sehen Sie bald alle Anfragen Ihrer Landingpages an einem Ort. Die Anmeldung per E-Mail-Link folgt
        in Kürze.
      </p>
    </main>
  );
}
