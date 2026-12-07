import type { NextConfig } from "next";
import { adminBackendProxySegment, adminBackendRoutes } from "./app/api/_lib/adminBackendRoutes";

const apiProxyTarget = process.env.NEXT_API_PROXY_TARGET?.replace(/\/$/, "");
const isProd = process.env.NODE_ENV === "production";

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self';",
      "object-src 'none'; base-uri 'self'; frame-ancestors 'none';",
      `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://challenges.cloudflare.com https://www.googletagmanager.com https://www.clarity.ms https://*.clarity.ms;`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;",
      "img-src 'self' data: blob: https: http:;",
      "font-src 'self' https://fonts.gstatic.com;",
      "frame-src 'self' https://challenges.cloudflare.com https://checkout.dlocalgo.com https://checkout-sbx.dlocalgo.com;",
      "connect-src 'self' ws: wss: https://www.apicountries.com https://www.clarity.ms https://*.clarity.ms https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com https://api.cloudinary.com https://*.cloudinary.com https://api.dlocalgo.com https://checkout.dlocalgo.com https://api-sbx.dlocalgo.com https://checkout-sbx.dlocalgo.com https://*.vercel.app;",
      "upgrade-insecure-requests;",
    ].join(" "),
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  outputFileTracingRoot: __dirname,
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    unoptimized: false,
    minimumCacheTTL: 3600,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
  async headers() {
    return [
      ...[
        "admin",
        "tgn-panel-control",
        "panel-oferente",
        "mi-plan",
        "featured-payment-return",
        "featured-payment-launch",
      ].map((route) => ({
        source: `/${route}/:path*`,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    return {
      // The backend owns these routes and the production database connection.
      beforeFiles: adminBackendRoutes.map((route) => ({
        source: `/api/admin/${route}`,
        destination: `/api/${adminBackendProxySegment}/${route}`,
      })),
      afterFiles: apiProxyTarget
        ? [{
            source: `/api/:path((?!${adminBackendProxySegment}(?:/|$)).*)?`,
            destination: `${apiProxyTarget}/api/:path`,
          }]
        : [],
    };
  },
};

export default nextConfig;
