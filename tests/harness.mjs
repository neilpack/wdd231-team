// A tiny test harness with no dependencies.
// The same test files run in the browser (tests/index.html) and in Node
// (node tests/run-node.mjs), which is what GitHub Actions uses.

const registered = [];
let currentGroup = "";

export function describe(name, fn) {
  const previous = currentGroup;
  currentGroup = previous ? `${previous} › ${name}` : name;
  fn();
  currentGroup = previous;
}

export function test(name, fn) {
  registered.push({ name: currentGroup ? `${currentGroup} › ${name}` : name, fn });
}

function isDeepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => isDeepEqual(a[key], b[key]));
}

const show = (value) => {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

export const assert = {
  ok(value, message = "Expected a truthy value") {
    if (!value) throw new Error(`${message} (got ${show(value)})`);
  },
  equal(actual, expected, message = "Values are not equal") {
    if (!Object.is(actual, expected)) throw new Error(`${message}\n  expected: ${show(expected)}\n  actual:   ${show(actual)}`);
  },
  deepEqual(actual, expected, message = "Values are not deeply equal") {
    if (!isDeepEqual(actual, expected)) throw new Error(`${message}\n  expected: ${show(expected)}\n  actual:   ${show(actual)}`);
  },
  throws(fn, message = "Expected the function to throw") {
    try {
      fn();
    } catch {
      return;
    }
    throw new Error(message);
  },
};

/** Run every registered test and return a summary. */
export async function run() {
  const results = [];
  for (const { name, fn } of registered) {
    try {
      await fn();
      results.push({ name, ok: true });
    } catch (error) {
      results.push({ name, ok: false, error: error?.message ?? String(error) });
    }
  }
  return {
    results,
    passed: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
  };
}

/** In-memory stand-in for localStorage, used by the storage tests. */
export class MemoryStorage {
  constructor(initial = {}) {
    this.data = new Map(Object.entries(initial));
  }
  getItem(key) {
    return this.data.has(key) ? this.data.get(key) : null;
  }
  setItem(key, value) {
    this.data.set(key, String(value));
  }
  removeItem(key) {
    this.data.delete(key);
  }
}
