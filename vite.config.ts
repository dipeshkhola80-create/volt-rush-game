import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

type BuildTarget = 'website' | 'crazygames' | 'itch' | 'playgama';

interface TargetConfig {
  target: BuildTarget;
  outDir: string;
  includeAdsense: boolean;
  includeMonetag: boolean;
  includeCrazyGames: boolean;
  includePlaygama: boolean;
}

function resolveTargetConfig(mode: string): TargetConfig {
  const raw = String(process.env.BUILD_TARGET || process.env.VITE_BUILD_TARGET || mode || '').toLowerCase();
  if (raw === 'playgama') {
    return {
      target: 'playgama',
      outDir: 'dist/playgama',
      includeAdsense: false,
      includeMonetag: false,
      includeCrazyGames: false,
      includePlaygama: true,
    };
  }
  if (raw === 'crazygames') {
    return {
      target: 'crazygames',
      outDir: 'dist-crazygames',
      includeAdsense: false,
      includeMonetag: false,
      includeCrazyGames: true,
      includePlaygama: false,
    };
  }
  if (raw === 'itch') {
    return {
      target: 'itch',
      outDir: 'dist-itch',
      includeAdsense: false,
      includeMonetag: false,
      includeCrazyGames: false,
      includePlaygama: false,
    };
  }
  if (raw === 'website') {
    return {
      target: 'website',
      outDir: 'dist-website',
      includeAdsense: false,
      includeMonetag: false,
      includeCrazyGames: true,
      includePlaygama: false,
    };
  }
  // Default `vite build` / dev keeps full Own Website config (ad-free) in `dist`
  return {
    target: 'website',
    outDir: 'dist',
    includeAdsense: false,
    includeMonetag: false,
    includeCrazyGames: true,
    includePlaygama: false,
  };
}

export default defineConfig(({mode}) => {
  const cfg = resolveTargetConfig(mode);
  return {
    base: './',
    define: {
      __BUILD_TARGET__: JSON.stringify(cfg.target),
    },
    build: {
      outDir: cfg.outDir,
      emptyOutDir: true,
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'platform-ad-filter',
        transformIndexHtml: {
          order: 'post',
          handler(html: string): string {
            let out = html;
            if (!cfg.includeAdsense) {
              out = out.replace(
                /[ \t]*<script\b[^>]*pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^>]*>(?:(?!<\/script>)[\s\S])*?<\/script>\r?\n?/gi,
                ''
              );
            }
            if (!cfg.includeMonetag) {
              out = out.replace(
                /[ \t]*<script\b[^>]*>(?:(?!<\/script>)[\s\S])*?(?:nap5k\.com|5gvci\.com|12537781)(?:(?!<\/script>)[\s\S])*?<\/script>\r?\n?/gi,
                ''
              );
            }
            if (!cfg.includeCrazyGames) {
              out = out.replace(
                /[ \t]*<script\b[^>]*sdk\.crazygames\.com\/crazygames-sdk-v3\.js[^>]*><\/script>\r?\n?/gi,
                ''
              );
            }
            if (cfg.includePlaygama) {
              const bridgeTag = '  <script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>\n';
              if (/<script\b/i.test(out)) {
                out = out.replace(/([ \t]*)<script\b/i, `${bridgeTag}$1<script`);
              } else {
                out = out.replace(/<\/head>/i, `${bridgeTag}</head>`);
              }
            }
            return out;
          },
        },
      },
      // Copies src/assets into outDir so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Also enforces platform-specific file cleanup.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const outPath = path.resolve(rootDir, cfg.outDir);
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(outPath, 'src/assets');
          if (fs.existsSync(outPath) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // Strip unreferenced AI Studio attachment copies from output builds.
          const distAiStudio = path.resolve(outPath, 'assets/aistudio');
          if (fs.existsSync(distAiStudio)) {
            fs.rmSync(distAiStudio, {recursive: true, force: true});
          }
          // Remove Monetag service worker from non-website builds.
          if (!cfg.includeMonetag) {
            const swPath = path.resolve(outPath, 'sw.js');
            if (fs.existsSync(swPath)) {
              fs.rmSync(swPath, {force: true});
            }
          }
          // Copy Playgama Bridge config strictly into dist/playgama/.
          const playgamaCfgDest = path.resolve(outPath, 'playgama-bridge-config.json');
          if (cfg.includePlaygama) {
            const playgamaCfgSrc = path.resolve(rootDir, 'playgama-bridge-config.json');
            if (fs.existsSync(playgamaCfgSrc)) {
              fs.copyFileSync(playgamaCfgSrc, playgamaCfgDest);
            }
          } else if (fs.existsSync(playgamaCfgDest)) {
            fs.rmSync(playgamaCfgDest, {force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: cfg.target === 'playgama'
        ? [
            { find: /^firebase\/(app|auth|firestore)$/, replacement: path.resolve(import.meta.dirname, 'js/stubs/firebase-stub.js') },
            { find: /^\.\/firebase\.js$/, replacement: path.resolve(import.meta.dirname, 'js/stubs/firebase-stub.js') },
            { find: /^\.\/multiplayer\.js$/, replacement: path.resolve(import.meta.dirname, 'js/stubs/multiplayer-stub.js') },
            { find: /^\.\/mp-ui\.js$/, replacement: path.resolve(import.meta.dirname, 'js/stubs/multiplayer-stub.js') },
            { find: '@', replacement: path.resolve(import.meta.dirname, '.') },
          ]
        : {
            '@': path.resolve(import.meta.dirname, '.'),
          },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
