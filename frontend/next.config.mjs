/** @type {import('next').NextConfig} */
const nextConfig = {
  // Note: 'output: export' removed — Vercel handles Next.js natively.
  // For local FastAPI serving, run 'npm run build && next export' manually.
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "",
  },
}

export default nextConfig
