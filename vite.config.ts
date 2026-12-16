import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages 하위 경로: BASE_PATH=/repo-name/ 로 빌드 (Actions에서 자동 설정)
const base = process.env.BASE_PATH || '/';

import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Zuno Workspace',
        short_name: 'Zuno Workspace',
        description: 'VJ workspace: LED guides, borders, 3D logo, SPVS report',
        theme_color: '#1A1816',
        background_color: '#1A1816',
        display: 'standalone',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        icons: [
          // PC 앱 아이콘: 여백 없이 꽉 차게 (maskable 은 넣지 않음 — 있으면 Mac Chrome이 줄여서 여백을 넣음)
          { src: 'icons/icon-192-v6.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512-v6.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-1080-v6.png', sizes: '1080x1080', type: 'image/png', purpose: 'any' },
        ],
      },
      workbox: {
        // 앱 셸 + 폰트(woff2) 전부 프리캐시 → 완전 오프라인
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,webmanifest}'],
        globIgnores: ['tools/vendor/ffmpeg/**', 'tools/fonts/**'], // ProRes 인코더(ffmpeg.wasm)·큐시트 한글 폰트는 쓸 때만 받음
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        // 도구 페이지(public/tools/*.html)는 각자 HTML로 열려야 함 → 앱 셸로 대체하지 않음
        navigateFallbackDenylist: [/\/tools\//, /^\/__\//], // /__/ = Firebase 로그인 주소: 앱 화면으로 바꿔치면 로그인 멈춤
        cleanupOutdatedCaches: true,
        // 도구가 쓰는 Google Fonts: 한 번 온라인으로 열면 오프라인에서도 같은 글꼴
        runtimeCaching: [
          {
            // 큐시트 폰트 프리셋(G마켓·프리텐다드·프리젠테이션): 한 번 쓰면 오프라인에서도
            urlPattern: ({ url }) => url.pathname.includes('/tools/fonts/'),
            handler: 'CacheFirst',
            options: { cacheName: 'cue-fonts', expiration: { maxEntries: 40 } },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-files', expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2020', assetsInlineLimit: 0,
    // 클럽 → AutoText: 조작판 + OBS 송출 화면 (앱 셸과 별도 페이지, 같은 Firebase 모듈을 묶어서 씀)
    rollupOptions: {
      input: {
        main: 'index.html',
        atPanel: 'tools/autotext/panel.html',
        atOutput: 'tools/autotext/output.html',
        atPhoto: 'tools/autotext/photo.html',
      },
    },
  },
});
