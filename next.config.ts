import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    webpackMemoryOptimizations: true,
  },
  devIndicators: {
    position: 'bottom-right',
  },
};

export default nextConfig;
