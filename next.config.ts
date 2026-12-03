import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* This is a live POS/inventory app: every admin route reads fresh DB
     state per-request, so static Cache Components semantics are disabled
     in favor of standard per-request dynamic rendering. */
  // The New design lived under /admin/yangi-dizayn until it replaced the Old design (now in the texnochegirma repo);
  // keep old bookmarks and links working.
  async redirects() {
    return [
      { source: "/admin/yangi-dizayn", destination: "/admin", permanent: true },
      { source: "/admin/yangi-dizayn/:path*", destination: "/admin/:path*", permanent: true },
      { source: "/admin/nasiya", destination: "/admin/qarz-daftari", permanent: true },
    ];
  },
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
