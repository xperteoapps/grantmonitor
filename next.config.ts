import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // forbidden() w panelu /app/admin (brak roli → 403)
    authInterrupts: true,
  },
  poweredByHeader: false,
  images: {
    // Grafiki marketingowe z Higgsfield (docs/06). Tylko folder konta Xperteo na CDN Higgsfield.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'd8j0ntlcm91z4.cloudfront.net',
        pathname: '/user_3FXNGw8f2f1hQm0DlDovEN823AQ/**',
      },
    ],
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
