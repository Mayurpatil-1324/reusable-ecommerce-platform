import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

const requiredDirs = [
  'apps/storefront',
  'apps/admin',
  'apps/backend',
  'apps/ai-service',
  'packages/shared-types',
  'packages/validation',
  'packages/theme-engine',
  'packages/page-builder',
  'packages/ui',
  'packages/product-engine',
  'packages/ecommerce-core',
  'packages/api-client',
  'store-configs/cosmetics',
  'store-configs/fashion',
  'deployment/docker',
  'deployment/environments',
  'deployment/scripts',
  'docs/architecture',
  'docs/database',
  'docs/api',
  'docs/security',
  'docs/deployment',
  'tests',
  'scripts',
];

const requiredFiles = [
  'package.json',
  'tsconfig.base.json',
  '.gitignore',
  '.editorconfig',
  'README.md',
  'docs/architecture/architecture-blueprint.md',
  'docs/architecture/monorepo-structure.md',
  'docs/architecture/technology-decisions.md',
  'docs/architecture/implementation-roadmap.md',
  'docs/architecture/configuration-strategy.md',
  'docs/database/database-strategy.md',
  'docs/deployment/deployment-strategy.md',
  'docs/security/security-baseline.md',
  'docs/api/api-conventions.md',
  'deployment/environments/backend.env.example',
  'deployment/environments/storefront.env.example',
  'deployment/environments/admin.env.example',
  'deployment/environments/ai-service.env.example',
];

const errors = [];
const checks = [];

const record = (ok, label, detail = '') => {
  checks.push({ ok, label, detail });
  if (!ok) {
    errors.push(`${label}${detail ? `: ${detail}` : ''}`);
  }
};

// 1. Required directories
for (const dir of requiredDirs) {
  const full = path.join(root, dir);
  const exists = fs.existsSync(full) && fs.statSync(full).isDirectory();
  record(exists, `dir:${dir}`, exists ? '' : 'missing directory');
}

// 2. Required files
for (const file of requiredFiles) {
  const full = path.join(root, file);
  const exists = fs.existsSync(full) && fs.statSync(full).isFile();
  record(exists, `file:${file}`, exists ? '' : 'missing file');
}

// 3. Validate root and workspace JSON files
const jsonFiles = ['package.json', 'tsconfig.base.json'];
const jsWorkspacePaths = [
  'apps/storefront',
  'apps/admin',
  'apps/backend',
  'packages/shared-types',
  'packages/validation',
  'packages/theme-engine',
  'packages/page-builder',
  'packages/ui',
  'packages/product-engine',
  'packages/ecommerce-core',
  'packages/api-client',
];

for (const ws of jsWorkspacePaths) {
  jsonFiles.push(`${ws}/package.json`);
}

const parsedWorkspaces = new Map();
for (const rel of jsonFiles) {
  const full = path.join(root, rel);
  try {
    const raw = fs.readFileSync(full, 'utf8');
    const parsed = JSON.parse(raw);
    parsedWorkspaces.set(rel, parsed);
    record(true, `json:${rel}`);
  } catch (err) {
    record(false, `json:${rel}`, err instanceof Error ? err.message : String(err));
  }
}

// 4. Verify workspace declaration & AI service exclusion
const rootPkg = parsedWorkspaces.get('package.json');
if (rootPkg) {
  const declared = Array.isArray(rootPkg.workspaces) ? rootPkg.workspaces : [];
  record(
    !declared.includes('apps/ai-service') && !declared.includes('apps/*'),
    'workspace:ai-service-excluded',
    'apps/ai-service must not be included in npm workspaces',
  );
  record(
    declared.includes('apps/storefront') &&
      declared.includes('apps/admin') &&
      declared.includes('apps/backend') &&
      declared.includes('packages/*'),
    'workspace:js-apps-declared',
    `found workspaces=${JSON.stringify(declared)}`,
  );
}

// 5. Ensure no duplicate workspace names & @platform/* scoping
const seenNames = new Set();
for (const ws of jsWorkspacePaths) {
  const pkg = parsedWorkspaces.get(`${ws}/package.json`);
  if (!pkg) continue;
  const scoped = typeof pkg.name === 'string' && pkg.name.startsWith('@platform/');
  record(scoped, `scope:${ws}`, scoped ? pkg.name : `expected @platform/*, got ${String(pkg.name)}`);
  record(!seenNames.has(pkg.name), `unique-name:${ws}`, `duplicate name ${pkg.name}`);
  seenNames.add(pkg.name);
}

// 6. Verify no real .env files accidentally exist & AI env example has no MONGODB_URI
function scanForEnvFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanForEnvFiles(full);
    } else if (/^\.env(\..+)?$/.test(entry.name) && entry.name !== '.env.example') {
      record(false, `secret-hygiene:${path.relative(root, full)}`, 'unexpected real .env file');
    }
  }
}
scanForEnvFiles(root);
record(true, 'secret-hygiene:scan-complete');

const aiEnvPath = path.join(root, 'deployment/environments/ai-service.env.example');
if (fs.existsSync(aiEnvPath)) {
  const aiEnv = fs.readFileSync(aiEnvPath, 'utf8');
  const hasActiveMongoVar = /^\s*MONGODB_URI\s*=/m.test(aiEnv);
  record(!hasActiveMongoVar, 'isolation:ai-service-no-mongo-uri', 'ai-service must not receive MONGODB_URI');
}

// 7. Verify frontend env examples expose no obvious secret variable names
for (const feEnv of [
  'deployment/environments/storefront.env.example',
  'deployment/environments/admin.env.example',
]) {
  const full = path.join(root, feEnv);
  if (fs.existsSync(full)) {
    const content = fs.readFileSync(full, 'utf8');
    const bad = /^\s*(VITE_.*(SECRET|PRIVATE|PASSWORD|MONGO|API_KEY)|MONGODB_URI|RAZORPAY_KEY_SECRET)\s*=/m.test(content);
    record(!bad, `secret-hygiene:${feEnv}`, 'frontend env template contains secret-like variable');
  }
}

// 8. Phase 2 checks: shared package exports, dist artifacts & cosmetics config
const phase2Packages = [
  'packages/shared-types',
  'packages/validation',
  'packages/theme-engine',
  'packages/page-builder',
  'packages/ui',
  'packages/product-engine',
  'packages/ecommerce-core',
  'packages/api-client',
];

for (const pkgPath of phase2Packages) {
  const pkg = parsedWorkspaces.get(`${pkgPath}/package.json`);
  if (!pkg) continue;
  record(
    typeof pkg.main === 'string' && typeof pkg.types === 'string' && Boolean(pkg.exports?.['.']),
    `exports:${pkgPath}`,
    'missing main, types, or exports["."]',
  );
  const tsconfigPath = path.join(root, pkgPath, 'tsconfig.json');
  record(fs.existsSync(tsconfigPath), `tsconfig:${pkgPath}`, 'missing tsconfig.json');
}

const cosmeticsConfigPath = path.join(root, 'store-configs/cosmetics/store.config.json');
const hasCosmeticsConfig = fs.existsSync(cosmeticsConfigPath);
record(hasCosmeticsConfig, 'config:cosmetics-present', 'missing store-configs/cosmetics/store.config.json');
if (hasCosmeticsConfig) {
  try {
    JSON.parse(fs.readFileSync(cosmeticsConfigPath, 'utf8'));
    record(true, 'json:store-configs/cosmetics/store.config.json');
  } catch (err) {
    record(
      false,
      'json:store-configs/cosmetics/store.config.json',
      err instanceof Error ? err.message : String(err),
    );
  }
}

const passed = checks.filter((c) => c.ok).length;
console.log(`Workspace verification: ${passed}/${checks.length} checks passed.`);
if (errors.length > 0) {
  console.error('Errors found:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
