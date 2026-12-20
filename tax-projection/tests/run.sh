#!/bin/sh
# Runs the engine tests with macOS's built-in JavaScriptCore (no Node needed).
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
"$JSC" js/engine/core.js js/params/federal-2026.js js/params/wa-2026.js \
  js/params/federal-2027.js js/params/wa-2027.js \
  js/engine/federal.js js/engine/states/wa.js js/engine/projection.js js/example.js \
  tests/engine.test.js \
  -e 'if (globalThis.__testResult.failed) throw new Error("tests failed")'
