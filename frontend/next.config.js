// Next.js loads this file ahead of next.config.ts; keep live headers here.
const isProd = process.env.NODE_ENV === 'production';
const securityHeaders = [
  // Observe compatibility with the site's external services before enforcement.
  { key: 'Content-Security-Policy-Report-Only', value: [
    "default-src 'self';",
    "object-src 'none'; base-uri 'self'; frame-ancestors 'none';",
    `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"} https://challenges.cloudflare.com https://www.googletagmanager.com https://www.clarity.ms https://*.clarity.ms;`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;",
    "img-src 'self' data: blob: https: http:;",
    "font-src 'self' https://fonts.gstatic.com;",
    "frame-src 'self' https://challenges.cloudflare.com https://checkout.dlocalgo.com https://checkout-sbx.dlocalgo.com;",
    "connect-src 'self' ws: wss: https://www.apicountries.com https://www.clarity.ms https://*.clarity.ms https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com https://api.cloudinary.com https://*.cloudinary.com https://api.dlocalgo.com https://checkout.dlocalgo.com https://api-sbx.dlocalgo.com https://checkout-sbx.dlocalgo.com https://*.vercel.app;",
    'upgrade-insecure-requests;',
  ].join(' ') },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [
      ...['admin', 'tgn-panel-control', 'panel-oferente', 'mi-plan', 'featured-payment-return', 'featured-payment-launch']
        .map((route) => ({ source: `/${route}/:path*`, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] })),
      { source: '/:path*', headers: securityHeaders },
    ];
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: '**' },
    ],
  },
};

module.exports = nextConfig;
