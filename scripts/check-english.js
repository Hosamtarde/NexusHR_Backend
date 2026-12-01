#!/usr/bin/env node
/**
 * Fails when a tracked text file contains Arabic characters, so the repository
 * stays English only. No dependencies: it reads `git ls-files` and scans each
 * text file (binary files are skipped).
 *
 *   npm run check:english
 *
 * Exit code 0 when nothing is found, 1 with a list of file:line:column
 * otherwise.
 */
const { execFileSync } = require('child_process');
const { readFileSync } = require('fs');

// Arabic (U+0600-06FF), Arabic Supplement (U+0750-077F) and Arabic
// Presentation Forms-A and -B (U+FB50-FDFF, U+FE70-FEFF). Written as
// escapes so this file does not match itself.
const ARABIC = new RegExp(
  '[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]',
  'g',
);

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip',
  '.gz', '.woff', '.woff2', '.ttf', '.otf', '.eot', '.mp4', '.mp3',
  '.xlsx', '.docx', '.pptx',
]);

function trackedFiles() {
  const output = execFileSync('git', ['ls-files', '-z'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return output.split('\0').filter(Boolean);
}

function isBinary(file, buffer) {
  const dot = file.lastIndexOf('.');
  if (dot !== -1 && BINARY_EXTENSIONS.has(file.slice(dot).toLowerCase())) {
    return true;
  }
  return buffer.includes(0);
}

function main() {
  const findings = [];
  let scanned = 0;

  for (const file of trackedFiles()) {
    let buffer;
    try {
      buffer = readFileSync(file);
    } catch {
      continue; // deleted in the working tree but still tracked
    }
    if (isBinary(file, buffer)) continue;
    scanned += 1;

    const lines = buffer.toString('utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      ARABIC.lastIndex = 0;
      const match = ARABIC.exec(line);
      if (match) {
        const count = line.match(ARABIC).length;
        findings.push(
          `${file}:${index + 1}:${match.index + 1}  ${count} Arabic character(s)`,
        );
      }
    });
  }

  if (findings.length) {
    console.error(
      `check:english found Arabic characters on ${findings.length} line(s):`,
    );
    for (const finding of findings) console.error(`  ${finding}`);
    console.error(
      'Translate these lines to English (a byte order mark at the start of a file also counts).',
    );
    process.exit(1);
  }

  console.log(`check:english: 0 findings in ${scanned} tracked text files.`);
}

main();
