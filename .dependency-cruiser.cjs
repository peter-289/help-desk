module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'domain-only-domain',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { pathNot: '^(src/domain/|node_modules/)' },
    },
    {
      name: 'lib-only-domain-lib',
      severity: 'error',
      from: { path: '^src/lib/' },
      to: { pathNot: '^(src/domain/|src/lib/|node_modules/)' },
    },
    {
      name: 'ui-only-lib-ui',
      severity: 'error',
      from: { path: '^src/ui/' },
      to: { pathNot: '^(src/lib/|src/ui/|node_modules/)' },
    },
    {
      name: 'api-ports-only-domain-ports',
      severity: 'error',
      from: { path: '^src/api/ports/' },
      to: { pathNot: '^(src/domain/|src/api/ports/|node_modules/)' },
    },
    {
      name: 'api-http-no-cross',
      severity: 'error',
      from: { path: '^src/api/http/' },
      to: { pathNot: '^(src/domain/|src/lib/|src/api/ports/|src/api/http/|src/api/errors[.]ts$|node_modules/)' },
    },
    {
      name: 'api-mock-no-cross',
      severity: 'error',
      from: { path: '^src/api/mock/' },
      to: { pathNot: '^(src/domain/|src/lib/|src/api/ports/|src/api/mock/|src/api/errors[.]ts$|node_modules/)' },
    },
    {
      name: 'features-layers',
      severity: 'error',
      from: { path: '^src/features/' },
      to: { pathNot: '^(src/domain/|src/lib/|src/ui/|src/api/|src/features/|node_modules/)' },
    },
    {
      name: 'pages-layers',
      severity: 'error',
      from: { path: '^src/pages/' },
      to: { pathNot: '^(src/domain/|src/lib/|src/ui/|src/features/|src/pages/|node_modules/)' },
    },
    {
      name: 'app-layers',
      severity: 'error',
      from: { path: '^src/app/' },
      to: {
        pathNot:
          '^(src/domain/|src/lib/|src/ui/|src/api/|src/features/|src/pages/|src/app/|node_modules/)',
      },
    },
  ],
  options: {
    doNotFollow: 'node_modules',
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['node', 'import', 'require', 'default'],
    },
  },
};
