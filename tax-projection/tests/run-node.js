// Runs the engine tests with Node (used in CI). Same files, same order as run.sh.
const path = require('path');
const root = path.join(__dirname, '..');
[
  'js/engine/core.js',
  'js/params/federal-2026.js',
  'js/params/wa-2026.js',
  'js/params/federal-2027.js',
  'js/params/wa-2027.js',
  'js/engine/federal.js',
  'js/engine/states/wa.js',
  'js/engine/projection.js',
  'js/example.js',
  'tests/engine.test.js',
].forEach((f) => require(path.join(root, f)));
if (!globalThis.__testResult || globalThis.__testResult.failed) process.exit(1);
