import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function lucideDirectImportsPlugin(): Plugin {
  let iconMap: Map<string, string> | null = null;
  const loadIconMap = () => {
    if (iconMap) return iconMap;
    iconMap = new Map<string, string>();
    try {
      const barrelPath = path.resolve(
        __dirname,
        'node_modules/lucide-react/dist/esm/lucide-react.js'
      );
      const src = fs.readFileSync(barrelPath, 'utf8');
      const exportRegex = /export\s*\{([^}]+)\}\s*from\s*['"]\.\/icons\/([^'"]+)['"]/g;
      let match: RegExpExecArray | null;
      while ((match = exportRegex.exec(src)) !== null) {
        const specifiers = match[1];
        const iconFile = match[2];
        for (const part of specifiers.split(',')) {
          const trimmed = part.trim();
          if (!trimmed) continue;
          const asMatch = trimmed.match(/^(?:default|\w+)\s+as\s+(\w+)$/);
          const exportedName = asMatch ? asMatch[1] : trimmed;
          if (exportedName) {
            iconMap.set(exportedName, `lucide-react/dist/esm/icons/${iconFile}`);
          }
        }
      }
    } catch {
      // Fall back to standard barrel resolution if format differs
    }
    return iconMap;
  };

  return {
    name: 'lucide-direct-imports',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (id.includes('node_modules') || !/\.[tj]sx?$/.test(id)) return null;
      if (!code.includes('lucide-react')) return null;
      const map = loadIconMap();
      if (map.size === 0) return null;

      let transformed = false;
      const importRegex = /import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"]\s*;?/g;
      const nextCode = code.replace(importRegex, (full, inner: string) => {
        const lines: string[] = [];
        const fallbackSpecs: string[] = [];
        for (const rawSpec of inner.split(',')) {
          const spec = rawSpec.trim();
          if (!spec) continue;
          if (spec.startsWith('type ')) {
            fallbackSpecs.push(spec);
            continue;
          }
          const aliasMatch = spec.match(/^(\w+)\s+as\s+(\w+)$/);
          const imported = aliasMatch ? aliasMatch[1] : spec;
          const local = aliasMatch ? aliasMatch[2] : spec;
          const target = map.get(imported);
          if (target) {
            lines.push(`import ${local} from '${target}';`);
          } else {
            fallbackSpecs.push(spec);
          }
        }
        if (lines.length === 0) return full;
        transformed = true;
        if (fallbackSpecs.length > 0) {
          lines.push(`import { ${fallbackSpecs.join(', ')} } from 'lucide-react';`);
        }
        return lines.join('\n');
      });

      return transformed ? {code: nextCode, map: null} : null;
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [lucideDirectImportsPlugin(), react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: [
        'react',
        'react-dom',
        'firebase',
        '@firebase/app',
        '@firebase/auth',
        '@firebase/firestore',
        '@firebase/component',
        '@firebase/util',
      ],
    },
    esbuild: {
      target: 'es2022',
    },
    build: {
      target: 'es2022',
      copyPublicDir: false,
      reportCompressedSize: false,
      sourcemap: false,
      minify: 'esbuild',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three')) return 'vendor-three';
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) return 'vendor-firebase';
            if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'vendor-charts';
            if (id.includes('node_modules/motion') || id.includes('node_modules/framer-motion') || id.includes('node_modules/gsap')) return 'vendor-motion';
            if (id.includes('node_modules')) return 'vendor';
          },
        },
      },
    },
    optimizeDeps: {
      noDiscovery: true,
      holdUntilCrawlEnd: false,
      esbuildOptions: {
        target: 'es2022',
      },
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'clsx',
        'tailwind-merge',
        'gsap',
        'motion/react',
        'papaparse',
        'qrcode.react',
        'react-confetti',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'three',
        'three/addons/environments/RoomEnvironment.js',
        'three/examples/jsm/utils/BufferGeometryUtils.js',
        'three/examples/jsm/loaders/GLTFLoader.js',
        'three/examples/jsm/utils/SkeletonUtils.js',
        'three/examples/jsm/controls/OrbitControls.js',
        'three/examples/jsm/environments/RoomEnvironment.js',
        'three/examples/jsm/postprocessing/EffectComposer.js',
        'three/examples/jsm/postprocessing/ShaderPass.js',
        'three/examples/jsm/postprocessing/UnrealBloomPass.js',
      ],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      ws: process.env.DISABLE_HMR === 'true' ? (false as const) : undefined,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
