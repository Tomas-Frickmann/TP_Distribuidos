import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: false,
  transpilePackages: ['@ovenbird/react'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
