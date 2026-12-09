import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // Allow access to remote image placeholder.
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**', // This allows any path under the hostname
      },
    ],
  },
  serverExternalPackages: ['better-sqlite3'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'motion'],
  },
  onDemandEntries: {
    maxInactiveAge: 60 * 60 * 1000,
    pagesBufferLength: 10,
  },
  webpack: (config, {dev, isServer, webpack}) => {
    if (!isServer) {
      config.output = {
        ...config.output,
        chunkLoadTimeout: 45000,
      };

      class VibeChunkRetryRuntimeModule extends webpack.RuntimeModule {
        private uniquePrefix: string;

        constructor(uniquePrefix: string) {
          super('vibe-chunk-retry', webpack.RuntimeModule.STAGE_TRIGGER);
          this.uniquePrefix = uniquePrefix;
        }

        generate() {
          const prefixLiteral = JSON.stringify(this.uniquePrefix);
          return [
            '(() => {',
            '  if (typeof document === "undefined" || typeof __webpack_require__ === "undefined" || !__webpack_require__.l) return;',
            '  var origLoadScript = __webpack_require__.l;',
            '  var dataWebpackPrefix = ' + prefixLiteral + ';',
            '  var stripQuery = function(u) {',
            '    if (typeof u !== "string") return "";',
            '    var idx = u.indexOf("?");',
            '    return idx === -1 ? u : u.slice(0, idx);',
            '  };',
            '  var isDeadScript = function(s) {',
            '    if (!s) return false;',
            '    if (s.getAttribute("data-vibe-err") === "1") return true;',
            '    try {',
            '      if (typeof performance !== "undefined" && performance.getEntriesByName && s.src) {',
            '        var entries = performance.getEntriesByName(s.src);',
            '        if (entries && entries.length > 0) return true;',
            '      }',
            '    } catch (e) {}',
            '    return false;',
            '  };',
            '  var cleanupDeadScripts = function(url, key) {',
            '    try {',
            '      var baseUrl = stripQuery(url);',
            '      var scripts = document.getElementsByTagName("script");',
            '      for (var i = scripts.length - 1; i >= 0; i--) {',
            '        var s = scripts[i];',
            '        var sAttr = s.getAttribute("src");',
            '        var sKey = s.getAttribute("data-webpack");',
            '        var matchesUrl = sAttr && (sAttr === url || stripQuery(sAttr) === baseUrl);',
            '        var matchesKey = key !== undefined && sKey === dataWebpackPrefix + key;',
            '        if ((matchesUrl || matchesKey) && isDeadScript(s) && s.parentNode) {',
            '          s.parentNode.removeChild(s);',
            '        }',
            '      }',
            '    } catch (e) {}',
            '  };',
            '  __webpack_require__.l = function(url, done, key, chunkId) {',
            '    cleanupDeadScripts(url, key);',
            '    var attempt = 0;',
            '    var maxRetries = 2;',
            '    var loadAttempt = function(targetUrl) {',
            '      origLoadScript(targetUrl, function(event) {',
            '        var isFailure = !event || event.type === "error" || event.type === "timeout";',
            '        if (isFailure && attempt < maxRetries) {',
            '          attempt += 1;',
            '          try {',
            '            var scripts = document.getElementsByTagName("script");',
            '            for (var i = scripts.length - 1; i >= 0; i--) {',
            '              var s = scripts[i];',
            '              if (key !== undefined && s.getAttribute("data-webpack") === dataWebpackPrefix + key && s.parentNode) {',
            '                s.parentNode.removeChild(s);',
            '              }',
            '            }',
            '          } catch (e) {}',
            '          var sep = url.indexOf("?") === -1 ? "?" : "&";',
            '          var retryUrl = url + sep + "_r=" + attempt + "_" + Date.now();',
            '          setTimeout(function() {',
            '            loadAttempt(retryUrl);',
            '          }, attempt * 400);',
            '          return;',
            '        }',
            '        if (typeof done === "function") done(event);',
            '      }, key, chunkId);',
            '    };',
            '    loadAttempt(url);',
            '  };',
            '})();',
          ].join('\n');
        }
      }

      config.plugins = config.plugins || [];
      config.plugins.push({
        apply(compiler: any) {
          compiler.hooks.thisCompilation.tap('VibeChunkRetryPlugin', (compilation: any) => {
            const uniqueName = compilation.outputOptions?.uniqueName || '_N_E';
            compilation.hooks.runtimeRequirementInTree
              .for(webpack.RuntimeGlobals.loadScript)
              .tap('VibeChunkRetryPlugin', (chunk: any) => {
                compilation.addRuntimeModule(
                  chunk,
                  new VibeChunkRetryRuntimeModule(`${uniqueName}:`)
                );
              });
          });
        },
      });
    }
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

export default nextConfig;
