// When this copy of the app was built, as Unix seconds (UTC).
//
// `scripts/write-build-info.js` writes src/build-info.json right before the app
// is run or packaged (package.json scripts and both build steps of the release
// workflow), and electron-builder packs it with the rest of src/. A formatted
// date is deliberately not stored: the About window converts the instant to
// the local time zone of the machine showing it, not the one that built it
// (releases are built on UTC runners). Kept free of `electron` so the tests and
// the build script can use it.

const fs = require('node:fs');
const path = require('node:path');

const BUILD_INFO_PATH = path.join(__dirname, 'build-info.json');

// Upper bound keeps the value inside Date's range (9999-12-31T23:59:59Z).
const MAX_EPOCH_SECONDS = 253402300799;

function isEpochSeconds(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_EPOCH_SECONDS;
}

// SOURCE_DATE_EPOCH (the reproducible-builds convention) wins over the clock.
function resolveBuiltAt(env = process.env, nowMs = Date.now()) {
  const fromEnv = (env.SOURCE_DATE_EPOCH || '').trim();
  if (/^\d+$/.test(fromEnv) && isEpochSeconds(Number(fromEnv))) {
    return Number(fromEnv);
  }
  return Math.floor(nowMs / 1000);
}

// Returns null when the file is missing or malformed (for example when the app
// is started with a bare `electron .` instead of a package.json script).
function readBuiltAt(file = BUILD_INFO_PATH) {
  try {
    const { builtAt } = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isEpochSeconds(builtAt) ? builtAt : null;
  } catch {
    return null;
  }
}

module.exports = { BUILD_INFO_PATH, resolveBuiltAt, readBuiltAt };
