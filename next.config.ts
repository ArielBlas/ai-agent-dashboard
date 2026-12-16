import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["@browserbasehq/stagehand", "@browserbasehq/sdk"],
  outputFileTracingIncludes: { "/api/agents/*/chat": ["./node_modules/@browserbasehq/stagehand/dist/**/*"] },
};

export default nextConfig;
