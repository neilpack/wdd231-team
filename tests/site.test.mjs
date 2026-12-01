// Site checks that need file-system access, so they run in Node only
// (locally with `node tests/run-node.mjs`, and in GitHub Actions on every pull request).
//
// They catch the kind of mistakes that work on a Windows laptop but break on
// GitHub Pages: wrong letter case in a file name, root-relative paths like
// "/styles/base.css", and missing files or module imports.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test, assert } from "./harness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set([".git", ".github", "node_modules", "docs"]);

function walk(dir, extensions) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walk(full, extensions));
    else if (extensions.some((ext) => entry.name.endsWith(ext))) found.push(full);
  }
  return found;
}

/** Like fs.existsSync, but case-sensitive on every operating system. */
function existsExactCase(absolutePath) {
  const relative = path.relative(ROOT, absolutePath);
  if (relative.startsWith("..")) return false;
  let current = ROOT;
  for (const part of relative.split(path.sep)) {
    if (!fs.existsSync(current) || !fs.readdirSync(current).includes(part)) return false;
    current = path.join(current, part);
  }
  return true;
}

const isExternal = (url) => /^(https?:|mailto:|tel:|data:|javascript:|#|$)/i.test(url);
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");

const htmlFiles = walk(ROOT, [".html"]);
const scriptFiles = walk(ROOT, [".js", ".mjs"]);

describe("site", () => {
  test("there are HTML pages to check", () => {
    assert.ok(htmlFiles.length >= 3, `expected at least 3 pages, found ${htmlFiles.length}`);
  });

  const titles = new Map();

  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, "utf8");
    const name = rel(file);
    const isTestPage = name.startsWith("tests/");

    test(`${name}: has lang, a title and a meta description`, () => {
      assert.ok(/<html[^>]+lang="[a-z-]+"/i.test(html), "missing <html lang>");
      const title = /<title>([^<]+)<\/title>/i.exec(html)?.[1]?.trim();
      assert.ok(title, "missing <title>");
      if (!isTestPage) {
        assert.ok(!titles.has(title), `title is the same as ${titles.get(title)}`);
        titles.set(title, name);
        assert.ok(/<meta\s+name="description"\s+content="[^"]{50,}"/i.test(html), "missing or very short meta description");
      }
    });

    test(`${name}: has exactly one <h1>`, () => {
      const count = (html.match(/<h1[\s>]/gi) ?? []).length;
      assert.equal(count, 1, "pages should have one main heading");
    });

    test(`${name}: every local link, script and stylesheet exists (case-sensitive)`, () => {
      const problems = [];
      for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]*)"/gi)) {
        if (isExternal(url)) continue;
        if (url.startsWith("/")) {
          problems.push(`"${url}" starts with "/" and will break on GitHub Pages; use a relative path`);
          continue;
        }
        const clean = decodeURIComponent(url.split(/[?#]/)[0]);
        if (!clean) continue;
        if (!existsExactCase(path.resolve(path.dirname(file), clean))) problems.push(`"${url}" not found`);
      }
      assert.deepEqual(problems, []);
    });

    test(`${name}: ids are unique and labels point at real ids`, () => {
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
      assert.deepEqual(duplicates, [], "duplicate ids");

      const missing = [];
      for (const [, attr, value] of html.matchAll(/\s(for|aria-describedby|aria-controls)="([^"]+)"/g)) {
        for (const id of value.split(/\s+/)) if (!ids.includes(id)) missing.push(`${attr}="${id}"`);
      }
      assert.deepEqual(missing, [], "references to ids that don't exist");
    });

    test(`${name}: images have alt text`, () => {
      const withoutAlt = [...html.matchAll(/<img\b[^>]*>/gi)].filter((m) => !/\salt=/.test(m[0]));
      assert.equal(withoutAlt.length, 0);
    });
  }

  for (const file of scriptFiles) {
    const source = fs.readFileSync(file, "utf8");
    const name = rel(file);
    test(`${name}: every relative import exists (case-sensitive)`, () => {
      const problems = [];
      const pattern = /(?:from\s*|import\s*\(\s*|import\s+)["'](\.{1,2}\/[^"']+)["']/g;
      for (const [, specifier] of source.matchAll(pattern)) {
        if (!existsExactCase(path.resolve(path.dirname(file), specifier))) problems.push(specifier);
      }
      assert.deepEqual(problems, []);
    });
  }
});
