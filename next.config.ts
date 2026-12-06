import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // ICP configs are read at runtime with fs, so make sure they ship with every API route.
  outputFileTracingIncludes: {
    "/api/**": ["./icp.yaml", "./forms.yaml", "./icp/**/*.yaml"],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
