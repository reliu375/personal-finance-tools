// Runs the engine tests with Node (used in CI). Same files, same order as run.sh.
const path = require('path');
const root = path.join(__dirname, '..');
[
  'js/fields.js',
  'js/engine.js',
  'tests/engine.test.js',
].forEach((f) => require(path.join(root, f)));
if (!globalThis.__testResult || globalThis.__testResult.failed) process.exit(1);
