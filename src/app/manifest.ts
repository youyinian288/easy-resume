import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";

export const runtime = "edge";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND.name.en,
    short_name: BRAND.name.en,
    description: `${BRAND.name.en} — an AI-powered resume editor.`,
    start_url: "/",
    display: "standalone",
    background_color: BRAND.themeColor,
    theme_color: BRAND.themeColor,
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png"
      },
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png"
      }
    ]
  };
}
