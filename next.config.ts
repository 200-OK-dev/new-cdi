import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permite solicitudes de desarrollo desde tu móvil
  allowedDevOrigins: [
    '192.168.100.6',
    // O más general para toda tu red local:
    '192.168.100.*'
  ],
  images: {
    domains: ['res.cloudinary.com', 'cdi.cdiacademia.com'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'cdi.cdiacademia.com',
        port: '',
        pathname: '/wp-content/uploads/**',
      },
    ],
  },
};

export default nextConfig;