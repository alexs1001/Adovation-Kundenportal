import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

/** Lets phones install the portal as an app; iPhones only allow push for installed apps. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: BRAND.name,
    short_name: BRAND.name,
    description: BRAND.description,
    lang: "de",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#121214",
    theme_color: "#121214",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      // The mark sits inside the safe zone, so Android may crop it to any shape.
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
