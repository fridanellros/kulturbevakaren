import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Builds a small self-contained server for the container image (step 7).
  output: "standalone",
};

export default nextConfig;
