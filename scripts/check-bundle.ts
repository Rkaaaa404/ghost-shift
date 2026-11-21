import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { scanBundle } from './lib/bundle-scan';

const dist = resolve(process.argv[2] ?? 'dist');

if (!existsSync(dist)) {
  console.error('check-bundle: dist/ not found. Run the build first.');
  process.exit(1);
}

const findings = scanBundle(dist);
if (findings.length > 0) {
  console.error('check-bundle: secrets or server-only code found in dist/:');
  for (const f of findings) console.error(`  ${f.file} (${f.label})`);
  process.exit(1);
}
console.log('check-bundle: dist/ is clean.');
