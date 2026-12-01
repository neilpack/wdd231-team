// Command-line test runner used locally and by GitHub Actions.
//   node tests/run-node.mjs
// Exits with code 1 if any test fails, which marks the pull request check as failed.
// Node is only used to *run the tests*. The website itself is plain HTML, CSS and JS.

import "./format.test.mjs";
import "./booking.test.mjs";
import "./storage.test.mjs";
import "./data.test.mjs";
import "./site.test.mjs";
import { run } from "./harness.mjs";

const { results, passed, failed } = await run();

for (const result of results) {
  if (result.ok) {
    console.log(`  ✓ ${result.name}`);
  } else {
    console.log(`  ✗ ${result.name}`);
    console.log(`      ${result.error.split("\n").join("\n      ")}`);
  }
}

console.log(`\n${passed} passed, ${failed} failed, ${results.length} total`);
process.exitCode = failed > 0 ? 1 : 0;
