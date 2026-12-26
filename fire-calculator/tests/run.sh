#!/bin/sh
# Runs the engine tests with macOS's built-in JavaScriptCore (no Node needed).
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
"$JSC" js/fields.js js/engine.js tests/engine.test.js \
  -e 'if (globalThis.__testResult.failed) throw new Error("tests failed")'
