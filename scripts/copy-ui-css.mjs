import fs from 'node:fs';
import path from 'node:path';

const uiSrc = path.join(process.cwd(), 'packages', 'ui', 'src');
const uiDist = path.join(process.cwd(), 'packages', 'ui', 'dist');

function copyCssRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyCssRecursive(srcPath, destPath);
    } else if (entry.name.endsWith('.css')) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

const copied = copyCssRecursive(uiSrc, uiDist);
console.log(`Copied ${copied} CSS file(s) from packages/ui/src to packages/ui/dist.`);
