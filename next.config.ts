import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The Surge token lives in server env only; nothing sensitive is inlined
  // into the client bundle (no NEXT_PUBLIC_* variables are used).
  reactStrictMode: true,
  experimental: {
    // Server Actions are enabled by default in Next 16; kept explicit for clarity.
    serverActions: { bodySizeLimit: '1mb' },
  },
}

export default nextConfig
