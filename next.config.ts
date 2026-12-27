import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const svgrOptions = {
  svgoConfig: {
    plugins: [
      {
        name: "preset-default",
        params: {
          overrides: {
            removeViewBox: false,
          },
        },
      },
    ],
  },
};

const nextConfig: NextConfig = {
  /* config options here */
  // Prevent `next dev` from overwriting the repository's tracked AGENTS.md on boot.
  agentRules: false,
  // Keep the Next.js dev indicator clear of the bottom-left sidebar account footer.
  devIndicators: {
    position: "bottom-right",
  },
  logging: {
    incomingRequests: {
      ignore: [
        /^\/api\/auth\/google\/callback(?:\?|$)/,
        /^\/reset-password(?:\?|$)/,
        /^\/verify-email(?:\?|$)/,
      ],
    },
  },
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/,
      use: [
        {
          loader: "@svgr/webpack",
          options: svgrOptions,
        },
      ],
    });
    return config;
  },
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "motion",
      "gsap",
      "@tanstack/react-query",
    ],
    // Disable persistent Turbopack dev cache to avoid stale-graph HMR reload loops
    // on Windows after branch switches, git pulls, or production builds.
    turbopackFileSystemCacheForDev: false,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    localPatterns: [
      {
        pathname: "/**",
      },
    ],
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.svg": {
        loaders: [
          {
            loader: "@svgr/webpack",
            options: svgrOptions,
          },
        ],
        as: "*.js",
      },
    },
  },
};

export default withNextIntl(nextConfig);
