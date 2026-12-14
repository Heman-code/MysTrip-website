import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // preload-eligible: 2 years, apply to subdomains. Safe to add outright —
  // Vercel already serves everything over HTTPS, so this just stops any
  // stray http:// link/typo from ever getting a plaintext response.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // same-origin-allow-popups, not same-origin: Razorpay checkout can pop a
  // new window/tab for UPI/netbanking/3DS flows that talks back to the
  // opener. Plain same-origin would sever that and silently break payment
  // callbacks — this still isolates the browsing context group from
  // cross-origin openers/openees without touching that flow.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self), interest-cohort=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://checkout.razorpay.com https://www.googletagmanager.com https://maps.googleapis.com",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' wss: https://www.google-analytics.com https://www.googletagmanager.com https://maps.googleapis.com https://maps.gstatic.com",
      "frame-src https://checkout.razorpay.com",
      "object-src 'none'",
      "base-uri 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // Dev server only: lets a second local hostname act as a second player in the
  // same browser (separate cookies). No effect on production builds.
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    resolveAlias: {
      // @vercel/blob pulls in all of undici (~500 KiB) just for fetch, which
      // pushes the Worker past Cloudflare's 3 MiB free-plan limit. Its own
      // browser shim re-exports globalThis.fetch, which workerd and Node have.
      undici: "./node_modules/@vercel/blob/dist/undici-browser.js",
    },
  },
  // Same alias for the webpack production build (see package.json "build").
  webpack(config, { isServer }) {
    if (isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        undici: require.resolve("./node_modules/@vercel/blob/dist/undici-browser.js"),
      };
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  images: {
    // Served as-is: photos are already converted to WebP at build time
    // (scripts/convert-images-to-webp.mjs), and on-the-fly resizing was the
    // bulk of the Fast Origin Transfer that got the Vercel Hobby plan paused.
    // Cloudflare's own image transforms cap out at 5k/month on the free plan.
    unoptimized: true,
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: process.env.NODE_ENV === "development" ? 0 : 31536000,
    qualities: [75, 90],
    // Capped below the Next.js default (which goes up to 3840) — nothing on
    // this site is displayed wider than ~1920px, so the larger buckets just
    // mean bigger cold-transform payloads on wide/high-DPR screens.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    // User-uploaded avatars, served from Vercel Blob's public storage.
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
    ],
  },
};

export default nextConfig;

// Lets `next dev` read Cloudflare bindings (KV, D1) via getCloudflareContext().
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
