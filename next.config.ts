import type { NextConfig } from "next";
import { execSync } from "node:child_process";

// Versão exibida no rodapé do menu: código curto do commit + data/hora do build.
// Na Vercel vem de VERCEL_GIT_COMMIT_SHA; local, do git.
function commitAtual(): string {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short=7 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "dev";
  }
}

const nextConfig: NextConfig = {
  serverExternalPackages: ['pdf-parse', 'pdfjs-dist', 'firebase-admin'],
  typescript: { ignoreBuildErrors: true },
  env: {
    NEXT_PUBLIC_VERSAO: commitAtual(),
    NEXT_PUBLIC_BUILD_EM: new Date().toISOString(),
    NEXT_PUBLIC_AMBIENTE: process.env.VERCEL_ENV ?? "local",
  },
};

export default nextConfig;
