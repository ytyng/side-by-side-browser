#!/usr/bin/env node
// Writes src/build-info.json ({ "builtAt": <Unix seconds> }) for the About
// window. Run before every `electron .` / electron-builder invocation; see
// src/build-info.js for why this is a timestamp rather than a formatted date.

const fs = require('node:fs');
const { BUILD_INFO_PATH, resolveBuiltAt } = require('../src/build-info');

const builtAt = resolveBuiltAt();
fs.writeFileSync(BUILD_INFO_PATH, `${JSON.stringify({ builtAt })}\n`);
console.log(`build-info: builtAt=${builtAt} (${new Date(builtAt * 1000).toISOString()})`);
