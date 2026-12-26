#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { read, limit, display, describe, problem, origin } = require('./source.js');

function check(filename) {
  const info = fs.lstatSync(filename);
  if (info.isDirectory()) {
    for (const name of fs.readdirSync(filename).sort()) {
      if (name !== '.git') visit(path.join(filename, name));
    }
    return;
  }
  if (!info.isFile() || !/\.html?$/i.test(filename)) return;
  if (info.size > limit) throw Error('File exceeds 4 MiB.');
  const { page, rows, problems } = read(fs.readFileSync(filename, 'utf8'));
  count++;
  console.log(`${display(filename)} — page default: ${page.value} ${describe(page)}`.trimEnd());
  for (const issue of problems) {
    if (issue.severity === 'error') status = Math.max(status, 1);
    console.log(`  ${problem(issue)}`);
  }
  for (const row of rows) {
    console.log(`  ${origin(row)}: ${row.value} ${describe(row)}`.trimEnd());
  }
}
function visit(filename) {
  try { check(filename); }
  catch (err) {
    status = 2;
    console.error(`${display(filename)}: ${display(err.message)}`);
  }
}
let count = 0, status = 0;
if (process.argv.length !== 3) {
  console.error('Usage: node check.js <folder-or-html-file>');
  status = 2;
} else {
  visit(process.argv[2]);
  if (!count && !status) {
    console.error('No HTML files found.');
    status = 2;
  }
}
process.exitCode = status;
