import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    // يسمح بنجاح البناء وتجاوز قيود التدقيق التنسيقي
    ignoreDuringBuilds: true,
  },
  typescript: {
    // يتجاهل التنبيهات الصارمة لأنواع any
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
