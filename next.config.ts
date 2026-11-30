import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Browser automation opens dev assets from 127.0.0.1 while the server may
  // listen on another local hostname; without this Next blocks its dev scripts.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
