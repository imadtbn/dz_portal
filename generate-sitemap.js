/**
 * Compatibility entry point for existing Node-based invocations.
 * Canonical/indexable URL discovery and sitemap serialization live in one Python generator.
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const script = path.join(__dirname, 'scripts', 'rebuild_indexing_files.py');
const python = process.platform === 'win32' ? 'python' : 'python3';
const result = spawnSync(python, [script], { stdio: 'inherit' });

if (result.error) {
  console.error('Unable to run the canonical sitemap generator:', result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
