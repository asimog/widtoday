import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The in-app database loads its own files from disk, so it must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  turbopack: { root: import.meta.dirname, rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } } },
};

export default nextConfig;
