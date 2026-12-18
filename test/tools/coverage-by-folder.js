/**
 * Prints a per-folder coverage table (lines / branches / functions) and the
 * files with the lowest function coverage, from a Jest json-summary report.
 *
 *   node test/tools/coverage-by-folder.js [coverage-summary.json] [--lowest=15]
 *
 * Default input: coverage/coverage-summary.json (written by test:cov and
 * test:cov:logic, which both add the json-summary reporter).
 */
const { readFileSync } = require('fs');
const { relative, sep } = require('path');

const args = process.argv.slice(2);
const input =
  args.find((a) => !a.startsWith('--')) ?? 'coverage/coverage-summary.json';
const lowestArg = args.find((a) => a.startsWith('--lowest='));
const lowest = lowestArg ? Number(lowestArg.split('=')[1]) : 15;

const summary = JSON.parse(readFileSync(input, 'utf8'));
const root = process.cwd();

/** src/modules/<name> per module, every other top-level folder of src as is. */
function folderOf(file) {
  const parts = relative(root, file).split(sep);
  if (parts[1] === 'modules' && parts.length > 3)
    return parts.slice(0, 3).join('/');
  if (parts[1] === 'database' && parts.length > 3)
    return parts.slice(0, 3).join('/');
  if (parts.length > 2) return parts.slice(0, 2).join('/');
  return 'src (root files)';
}

const keys = ['lines', 'branches', 'functions'];
const folders = new Map();
const files = [];
for (const [file, data] of Object.entries(summary)) {
  if (file === 'total') continue;
  const folder = folderOf(file);
  const acc = folders.get(folder) ?? {
    lines: [0, 0],
    branches: [0, 0],
    functions: [0, 0],
  };
  for (const k of keys) {
    acc[k][0] += data[k].covered;
    acc[k][1] += data[k].total;
  }
  folders.set(folder, acc);
  files.push({ file: relative(root, file).split(sep).join('/'), ...data });
}

const pct = ([c, t]) => (t === 0 ? '100.00' : ((c / t) * 100).toFixed(2));
const cell = (v) => `${pct(v)}% (${v[0]}/${v[1]})`;

console.log('| Folder | Lines | Branches | Functions |');
console.log('|---|---:|---:|---:|');
for (const [folder, acc] of [...folders.entries()].sort()) {
  console.log(
    `| \`${folder}\` | ${cell(acc.lines)} | ${cell(acc.branches)} | ${cell(acc.functions)} |`,
  );
}
const t = summary.total;
console.log(
  `| **Total** | **${cell([t.lines.covered, t.lines.total])}** | **${cell([t.branches.covered, t.branches.total])}** | **${cell([t.functions.covered, t.functions.total])}** |`,
);

console.log(
  `\nLowest function coverage (files with at least one function, top ${lowest}):\n`,
);
console.log('| File | Functions | Lines |');
console.log('|---|---:|---:|');
files
  .filter((f) => f.functions.total > 0)
  .sort(
    (a, b) =>
      a.functions.pct - b.functions.pct ||
      b.functions.total -
        b.functions.covered -
        (a.functions.total - a.functions.covered),
  )
  .slice(0, lowest)
  .forEach((f) =>
    console.log(
      `| \`${f.file}\` | ${f.functions.pct}% (${f.functions.covered}/${f.functions.total}) | ${f.lines.pct}% |`,
    ),
  );
