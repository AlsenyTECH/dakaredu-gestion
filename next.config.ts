import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["exceljs", "bcryptjs", "pdf-lib", "qrcode"],
  // Le logo est lu sur le disque pour les reçus PDF : il doit être embarqué dans la fonction serveur.
  outputFileTracingIncludes: {
    "/api/receipts/[id]/pdf": ["./public/logo-dakaredu.jpg"],
    "/recus/[id]": ["./public/logo-dakaredu.jpg"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
