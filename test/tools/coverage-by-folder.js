/**
 * Prints a per-folder coverage table (lines / branches / functions) and the
 * files with the lowest function coverage, in Markdown.
 *
 *   npm run coverage:folders                        # after npm run test:cov
 *   npm run coverage:folders -- coverage/logic      # after npm run test:cov:logic
 *   npm run coverage:folders -- coverage --lowest=25
 *
 * Reads <dir>/coverage-final.json, which Jest writes with its default
 * reporters, and computes the totals with istanbul like the text report.
 */
const { readFileSync } = require('fs');
const { join, relative, sep } = require('path');
const { createCoverageMap } = require('istanbul-lib-coverage');

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--')) ?? 'coverage';
const lowestArg = args.find((a) => a.startsWith('--lowest='));
const lowest = lowestArg ? Number(lowestArg.split('=')[1]) : 15;

const map = createCoverageMap(
  JSON.parse(readFileSync(join(dir, 'coverage-final.json'), 'utf8')),
);
const root = process.cwd();
const keys = ['lines', 'branches', 'functions'];

/** src/modules/<name> and src/database/<name> per folder, the rest as is. */
function folderOf(file) {
  const parts = relative(root, file).split(sep);
  if (['modules', 'database'].includes(parts[1]) && parts.length > 3) {
    return parts.slice(0, 3).join('/');
  }
  if (parts.length > 2) return parts.slice(0, 2).join('/');
  return 'src (root files)';
}

const empty = () => ({ lines: [0, 0], branches: [0, 0], functions: [0, 0] });
const folders = new Map();
const total = empty();
const files = [];

for (const file of map.files()) {
  const summary = map.fileCoverageFor(file).toSummary().data;
  const folder = folderOf(file);
  const acc = folders.get(folder) ?? empty();
  for (const k of keys) {
    acc[k][0] += summary[k].covered;
    acc[k][1] += summary[k].total;
    total[k][0] += summary[k].covered;
    total[k][1] += summary[k].total;
  }
  folders.set(folder, acc);
  files.push({ file: relative(root, file).split(sep).join('/'), ...summary });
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
console.log(
  `| **Total** | **${cell(total.lines)}** | **${cell(total.branches)}** | **${cell(total.functions)}** |`,
);

console.log(
  `\nLowest function coverage (files with at least one function, first ${lowest}):\n`,
);
console.log('| File | Functions | Lines |');
console.log('|---|---:|---:|');
const uncovered = (f) => f.functions.total - f.functions.covered;
files
  .filter((f) => f.functions.total > 0)
  .sort(
    (a, b) => a.functions.pct - b.functions.pct || uncovered(b) - uncovered(a),
  )
  .slice(0, lowest)
  .forEach((f) =>
    console.log(
      `| \`${f.file}\` | ${f.functions.pct}% (${f.functions.covered}/${f.functions.total}) | ${f.lines.pct}% |`,
    ),
  );
