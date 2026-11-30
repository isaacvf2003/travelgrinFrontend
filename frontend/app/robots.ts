import type { MetadataRoute } from "next";

// Entorno de pruebas: bloquear indexación en buscadores.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: "/",
      },
    ],
  };
}
