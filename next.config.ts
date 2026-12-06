import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/.well-known/oauth-protected-resource/api/mcp',
          destination: '/api/mcp/metadata',
        },
      ],
    };
  },
};
export default nextConfig;
