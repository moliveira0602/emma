import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: { position: "bottom-right" }, // à esquerda tapava o botão do menu
  compress: false, // o SSE de /api/events não pode ficar em buffer
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL || "http://127.0.0.1:3471"}/api/:path*` }];
  },
};
export default config;
