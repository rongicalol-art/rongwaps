import { studyPacksPlugin } from './scripts/performance/studyPacks';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Keep font definitions in their canonical generated source, parse only the chosen family at runtime. */
function chineseFontStylesPlugin(): Plugin {
  const families = new Set(['Huninn', 'Rounded-SC', 'TW-EduKai', 'LXGW-WenKai']);
  return {
    name: 'rongwaps-chinese-font-styles',
    enforce: 'pre',
    async load(id) {
      const [file, query] = id.split('?');
      const params = new URLSearchParams(query);
      const family = params.get('family');
      // `slices=core|rare`: the course's glyphs, or the rest (marked by scripts/fonts/split-chinese-fonts.py).
      const slices = params.get('slices');
      if (!family || file !== path.resolve(__dirname, 'src/styles/fonts.generated.css')) return;
      if (!families.has(family)) throw new Error('Unknown Chinese font family');
      if (slices !== null && slices !== 'core' && slices !== 'rare') throw new Error('Unknown font slice set');
      this.addWatchFile(file);
      const source = await readFile(file, 'utf8');
      const faces = [...source.matchAll(/@font-face\s*\{[^}]+\}/g)]
        .map(([face]) => face).filter((face) => face.includes(`font-family: '${family}'`))
        .filter((face) => !slices || face.includes(`/* ${slices} */`));
      if (slices && faces.length === 0) throw new Error(`No ${slices} slices for ${family}`);
      return faces.join('\n');
    },
  };
}

function startHereAudioDevPlugin(): Plugin {
  const worktreeAudioDir = path.resolve(__dirname, 'output/start-here-audio');
  return {
    name: 'start-here-audio-dev',
    configureServer(server) {
      server.middlewares.use('/__start-here-audio', async (req, res, next) => {
        const file = (req.url ?? '').split('?')[0].replace(/^\/+/, '');
        if (!/^[a-f0-9]{12}\.mp3$/.test(file) || (req.method !== 'GET' && req.method !== 'HEAD')) return next();

        const audio = await readFile(path.join(worktreeAudioDir, file)).catch(() => null);
        if (!audio) {
          res.statusCode = 404;
          return res.end();
        }

        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Accept-Ranges', 'bytes');
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
        const start = range ? (range[1] ? Number(range[1]) : Math.max(0, audio.length - Number(range[2]))) : 0;
        const end = range?.[1] && range[2] ? Math.min(Number(range[2]), audio.length - 1) : audio.length - 1;
        if (start > end) {
          res.statusCode = 416;
          res.setHeader('Content-Range', `bytes */${audio.length}`);
          return res.end();
        }
        if (range) {
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${audio.length}`);
        }
        res.setHeader('Content-Length', end - start + 1);
        return res.end(req.method === 'HEAD' ? undefined : audio.subarray(start, end + 1));
      });
    },
  };
}

/**
 * JSX in `src/` goes through src/lib/interface/, which shows the interface in the learner's language. Done here and
 * not with `jsxImportSource`, which would bundle a second copy of that module while developing.
 */
function interfaceLanguagePlugin(): Plugin {
  const source = path.resolve(__dirname, 'src') + path.sep;
  const runtime = path.resolve(source, 'lib/interface') + path.sep;
  return {
    name: 'rongwaps-interface-language',
    enforce: 'pre',
    resolveId(id, importer) {
      const name = /^react\/(jsx(?:-dev)?-runtime)$/.exec(id)?.[1];
      return name && importer?.startsWith(source) && !importer.startsWith(runtime) ? `${runtime}${name}.ts` : undefined;
    },
  };
}

function decompositionRuntimeDevPackPlugin(): Plugin {
  const configuredPackRoot = process.env.DECOMPOSITION_RUNTIME_PACK_DIR
    || process.env.VITE_DECOMPOSITION_RUNTIME_PACK_DIR;
  const packCandidates = [
    'output/decomposition-runtime/production',
    'output/decomposition-runtime/phase4-full-coverage-candidate',
    'output/decomposition-runtime/phase4-candidate',
  ];
  const defaultPackRoot = packCandidates.find((dir) => (
    existsSync(path.resolve(__dirname, dir, 'manifest.json'))
  )) ?? packCandidates[0];
  const packRoot = path.resolve(
    __dirname,
    configuredPackRoot ?? defaultPackRoot,
  );
  return {
    name: 'rongwaps-decomposition-runtime-dev-pack',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__decomposition-runtime', async (request, response, next) => {
        const requestPath = decodeURIComponent((request.url || '/manifest.json').split('?')[0]);
        if (!requestPath.endsWith('.json')) {
          next();
          return;
        }
        const target = path.resolve(packRoot, `.${requestPath}`);
        if (target !== packRoot && !target.startsWith(`${packRoot}${path.sep}`)) {
          next();
          return;
        }
        try {
          const contents = await readFile(target);
          response.statusCode = 200;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(contents);
        } catch {
          next();
        }
      });
    },
  };
}

// Precache the actual entry graph. Unopened screens and animations are cached
// on first use instead of downloading the whole application after every update.
const shellAssets = new Set<string>();
const shellPrecachePlugin: Plugin = {
  name: 'rongwaps-shell-precache',
  generateBundle(_options, bundle) {
    shellAssets.clear();
    const visit = (name: string) => {
      if (shellAssets.has(name)) return;
      shellAssets.add(name);
      const chunk = bundle[name];
      if (chunk?.type === 'chunk') {
        chunk.imports.forEach(visit);
        const metadata = (chunk as typeof chunk & { viteMetadata?: { importedCss: Set<string> } }).viteMetadata;
        metadata?.importedCss.forEach((style) => shellAssets.add(style));
      }
    };
    for (const item of Object.values(bundle)) if (item.type === 'chunk' && item.isEntry) visit(item.fileName);
    // The sign-in library loads right after the first screen (src/services/supabaseClient.ts), not with it.
    // Keep it in the shell so an offline start still finds the saved session instead of showing sign-in.
    for (const item of Object.values(bundle)) if (item.type === 'chunk' && item.name === 'supabase') visit(item.fileName);
  },
};

const pwaPlugin = VitePWA({
  // Reuse the existing hand-written public/manifest.json; do not generate a
  // second manifest from the plugin.
  manifest: false,
  // 'prompt' (no auto-reload), but the new worker activates at once
  // (skipWaiting below): open pages keep running and pick up the new build on
  // their next load. A waiting worker could strand signed-out visitors, who
  // never see PwaUpdatePrompt, on a stale build (e.g. after a key rotation).
  registerType: 'prompt',
  // Registration goes through virtual:pwa-register/react (single path).
  injectRegister: false,
  strategies: 'generateSW',
  devOptions: { enabled: false },
  workbox: {
    // Study reminders: the push and notification-click handlers (public/reminder-sw.js).
    importScripts: ['/reminder-sw.js'],
    skipWaiting: true,
    clientsClaim: true,
    // Precache only the app shell. Lesson packs (public/data) are kept by the
    // browser's own HTTP cache (the server marks versioned files as permanent)
    // and recordings by the audio Cache Storage; neither is precached here.
    globPatterns: ['index.html', 'icons/*.{svg,png,ico}', 'assets/*.{js,css}'],
    manifestTransforms: [async (entries) => ({
      manifest: entries.filter((entry) => !/\.(js|css)$/.test(entry.url) || shellAssets.has(entry.url)),
      warnings: [],
    })],
    globIgnores: [
      'data/**',
      'videos/**',
      // Chinese font slices (public/fonts/<family>/<family>.<n>.woff2): only the first
      // core slice (.0) is precached; the rest are
      // runtime-cached on first use (see the /fonts rule below).
      'fonts/*/*.[1-9].woff2',
      'fonts/*/*.[1-9][0-9].woff2',
      '**/sw.js',
      '**/workbox-*.js',
    ],
    navigateFallback: '/index.html',
    // A PDF opened from a search result is a file, not a screen of the app.
    navigateFallbackDenylist: [/^\/api\//, /^\/downloads\//],
    runtimeCaching: [
      {
        // Code for screens opened so far. A build has about 180 script and style files and old builds leave
        // theirs behind, so this list must hold more than one build; pictures have their own list below,
        // or browsing them would push out the screens a learner already opened (they then fail offline).
        urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.*\.(?:js|css|wasm)$/.test(url.pathname),
        handler: 'CacheFirst',
        options: {
          cacheName: 'rongwaps-code',
          expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
          cacheableResponse: { statuses: [200] },
        },
      },
      {
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
        handler: 'CacheFirst',
        options: {
          cacheName: 'rongwaps-assets',
          expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
          cacheableResponse: { statuses: [200] },
        },
      },
      {
        // Self-hosted fonts excluded from the precache above: cached on first
        // fetch, then served from cache for a year.
        urlPattern: ({ url }) => url.pathname.startsWith('/fonts/') && url.pathname.endsWith('.woff2'),
        handler: 'CacheFirst',
        options: {
          cacheName: 'fonts',
          expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 365 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      {
        // Stroke-order data (open, version-pinned hanzi-writer-data): ~3 kB per character,
        // kept so characters already viewed also draw offline.
        urlPattern: /^https:\/\/(cdn\.jsdelivr\.net\/npm\/hanzi-writer-data@|unpkg\.com\/hanzi-writer-data@)/,
        handler: 'CacheFirst',
        options: {
          cacheName: 'rongwaps-stroke-data',
          expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 365 },
          cacheableResponse: { statuses: [200] },
        },
      },
    ],
  },
});

// Sentry release = the deployed commit (the Deploy workflow sets APP_COMMIT for the build).
process.env.VITE_APP_RELEASE ||= process.env.APP_COMMIT ?? '';

export default defineConfig(() => {
  return {
    plugins: [studyPacksPlugin(), chineseFontStylesPlugin(), interfaceLanguagePlugin(), react(), tailwindcss(), startHereAudioDevPlugin(), decompositionRuntimeDevPackPlugin(), shellPrecachePlugin, pwaPlugin],
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      // Maps only when they will be uploaded to Sentry; scripts/build/uploadSourceMaps.ts
      // deletes them from dist afterwards, so source code is never served.
      sourcemap: process.env.SENTRY_AUTH_TOKEN ? ('hidden' as const) : false,
      // scripts/build/prerender.ts maps source asset paths to their hashed files with it.
      manifest: true,
      rolldownOptions: {
        output: {
          // Higher priority wins when a module matches two groups (lottie-react and
          // react-router import React, which must stay in vendor-react).
          codeSplitting: {
            groups: [
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 70 },
              { name: 'vendor-motion', test: /node_modules[\\/][^\\/]*motion/, priority: 60 },
              { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 50 },
              { name: 'hanzi-writer', test: /node_modules[\\/]hanzi-writer[\\/]/, priority: 40 },
              { name: 'vendor-lottie', test: /node_modules[\\/](lottie-web|lottie-react)[\\/]/, priority: 30 },
              { name: 'vendor-router', test: /node_modules[\\/]react-router/, priority: 20 },
              // The part-id manifest (~10 KB) is the only grammar module the
              // curriculum dashboard, the activity wrapper and the dictionary
              // screens import — they just need to know which parts exist. Keep
              // it OUT of the authored-lesson chunk: while the two were grouped
              // together, every one of those statically-imported screens pulled
              // the whole ~2.4 MB lesson corpus (7 MB of raw JSON) onto its
              // critical path. The lesson corpus must stay reachable only
              // through dynamic import().
              { name: 'data-grammar-manifest', test: /src[\\/]data[\\/]interactiveGrammarManifest/, priority: 10 },
            ],
          },
        },
      },
    },
    resolve: {
      alias: [
        { find: '@', replacement: path.resolve(__dirname, '.') },
        // lottie-react's `browser` field points at a UMD file, whose default export Vite 8 hands
        // over as the whole module object (React error 130). Its ES build exports the component.
        { find: /^lottie-react$/, replacement: 'lottie-react/build/index.es.js' },
      ],
    },
    // Pre-bundle from the app entry only: by default Vite scans every .html in the
    // repo, including gitignored prototypes in output/ that import stale code.
    optimizeDeps: {
      entries: ['index.html'],
      // Its WASM files load by URL next to the module; pre-bundling would move the module away from them.
      exclude: ['@jsquash/webp'],
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâ€”file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
