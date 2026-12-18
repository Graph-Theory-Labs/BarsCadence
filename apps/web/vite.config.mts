import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import basicSsl from '@vitejs/plugin-basic-ssl';

const here = path.dirname(fileURLToPath(import.meta.url));
/** The builds of the linked workspace packages: the data models, and the generation engine that runs on them. */
const LINKED_BUILDS = [
    path.resolve(here, '../../packages/data-models/dist'),
    path.resolve(here, '../../packages/music-framework/dist'),
];
const DEPS_METADATA = path.resolve(here, 'node_modules/.vite/deps/_metadata.json');

function newestChange(target : string) : number {
    if (!fs.existsSync(target)) {
        return 0;
    }
    const stat = fs.statSync(target);
    if (!stat.isDirectory()) {
        return stat.mtimeMs;
    }
    return Math.max(stat.mtimeMs, ...fs.readdirSync(target).map((entry) => newestChange(path.join(target, entry))));
}

/**
 * The data models and the engine are linked workspace packages the dev
 * server pre-bundles, and Vite only re-bundles a dependency when the
 * lockfile or config changes. Rebuilding a package would leave the dev
 * server serving the old copy, and a new export would be undefined in the
 * browser. This re-bundles them at startup when a build is newer than the
 * cache, and restarts the server with a fresh bundle when one is rebuilt
 * while running.
 */
function refreshLinkedPackages() : Plugin {
    return {
        name: 'refresh-linked-packages',
        apply: 'serve',
        config() {
            return Math.max(...LINKED_BUILDS.map(newestChange)) > newestChange(DEPS_METADATA) ? { optimizeDeps: { force: true } } : undefined;
        },
        configureServer(server) {
            // Each package's folder, not its build alone: the engine's build removes its dist before writing it,
            // and a watch on a folder that has been removed does not see the one that takes its place.
            server.watcher.add(LINKED_BUILDS.map((build) => path.dirname(build)));
            let pending : ReturnType<typeof setTimeout> | undefined;
            const onChange = (file : string) => {
                if (!LINKED_BUILDS.some((build) => file.startsWith(build)) || file.endsWith('.tsbuildinfo')) {
                    return;
                }
                // A build writes many files; restart once it has finished.
                clearTimeout(pending);
                pending = setTimeout(() => {
                    server.config.logger.info('a linked package was rebuilt; re-bundling them', { timestamp: true });
                    server.restart(true);
                }, 500);
            };
            server.watcher.on('change', onChange);
            server.watcher.on('add', onChange);
        },
    };
}

/**
 * The client serves from /bars/ on graphtheorylabs.com and from / in
 * development. BASE_PATH, the one value the source reads through
 * process.env, is defined here. Setting SERVER=http skips the self-signed
 * certificate for a plain http dev server.
 */
export default defineConfig(({ mode }) => {
    const production = mode === 'production';
    const https = process.env.SERVER !== 'http';

    return {
        base: production ? '/bars/' : '/',
        define: {
            'process.env.BASE_PATH': JSON.stringify(production ? '/bars' : '/'),
        },
        plugins: [
            react(),
            refreshLinkedPackages(),
            // Every .svg import is a React component, as it was under SVGR for webpack.
            svgr({ include: '**/*.svg', svgrOptions: { ref: true, memo: true, svgo: false } }),
            ...(https ? [basicSsl()] : []),
        ],
        optimizeDeps: {
            // Linked workspace packages built as CommonJS; the dev server must
            // pre-bundle them to ESM, which it only does on its own for node_modules.
            include: ['@barscadence/barsdatamodels', '@barscadence/barsmusicframework'],
        },
        server: {
            port: 9000,
        },
        preview: { port: 9000 },
        build: {
            outDir: 'dist',
            emptyOutDir: true,
            // Flat output: the site's cache rules match bars/*.js, *.css and *.woff2 at the top level.
            assetsDir: '',
            sourcemap: false,
            rolldownOptions: {
                output: {
                    codeSplitting: {
                        // React and the router change far less often than the app, so they get a chunk of their
                        // own and a returning visitor keeps it across deploys. MUI stays with the code that uses
                        // it, so the portal does not load the editor's components.
                        groups: [{ name: 'framework', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ }],
                    },
                },
            },
        },
    };
});
