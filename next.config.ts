import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg", "pdf-parse", "mammoth", "tiktoken", "applicationinsights"],
  // Remove X-Powered-By header (security + minor bandwidth)
  poweredByHeader: false,
  // Compress responses
  compress: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "aulaistorage.blob.core.windows.net",
      },
    ],
    // Limit image sizes to commonly needed breakpoints
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    // Cache images for 60 days
    minimumCacheTTL: 60 * 60 * 24 * 60,
  },
  // Enable experimental features for performance
  experimental: {
    // Optimize server component rendering by caching calls within the same request
    ppr: false,
  },
};

export default nextConfig;
