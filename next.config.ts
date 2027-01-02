import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* The workers.dev address serves a copy of the site; only makeudocs.com belongs in search. */
  async headers() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: ".*\\.workers\\.dev" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },

  allowedDevOrigins: [
    "192.168.1.4",
  ],
};

export default nextConfig;