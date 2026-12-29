import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Builds a small self-contained server for the container image (step 7).
  output: "standalone",
  // Next can write an AGENTS.md with instructions for AI agents on every
  // `next dev`. Instructions for agents live in CLAUDE.md, reviewed like code.
  agentRules: false,
  experimental: {
    // Upgrades go through Dependabot and reviewed pull requests.
    agentUpgrade: false,
  },
};

export default nextConfig;
