import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Trailing slashes help iOS PWA scope matching
  // Without this, /home may be considered outside scope of /
  trailingSlash: true,
  // Required for PostHog source map upload — generates .map files in .next/static/chunks
  productionBrowserSourceMaps: true,
  // Include the original fundraising HTML documents in serverless route bundles.
  outputFileTracingIncludes: {
    "/fundraising": ["./src/lib/fundraising/views/dashboard.html"],
  },
  experimental: {
    // @ts-expect-error nodeMiddleware is supported at runtime but not yet in Next.js TS types
    nodeMiddleware: true,
  },
};

export default nextConfig;
