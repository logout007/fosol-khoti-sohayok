import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Photos are shrunk and voice notes capped in the browser; Vercel's own limit is 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
