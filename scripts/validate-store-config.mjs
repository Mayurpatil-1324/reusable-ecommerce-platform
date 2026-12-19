import fs from 'node:fs';
import path from 'node:path';
import { validateStoreConfig } from '../packages/validation/dist/index.js';

const targetArg = process.argv[2] ?? 'store-configs/cosmetics/store.config.json';
const fullPath = path.resolve(process.cwd(), targetArg);

if (!fs.existsSync(fullPath)) {
  console.error(`Store config file not found: ${fullPath}`);
  process.exit(1);
}

let raw;
try {
  raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
} catch (err) {
  console.error(`Invalid JSON in ${targetArg}: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const result = validateStoreConfig(raw);
if (!result.success) {
  console.error(`Store config validation failed for ${targetArg}:`);
  for (const issue of result.error.issues) {
    console.error(`  - [${issue.path.join('.')}] ${issue.message}`);
  }
  process.exit(1);
}

console.log(
  `Store config valid: ${result.data.storeId} ("${result.data.storeName}", v${result.data.schemaVersion}, ${result.data.categories.length} categories, ${result.data.homepageSections.length} sections).`,
);
