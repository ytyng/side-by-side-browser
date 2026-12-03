const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it } = require('node:test');

const { resolveBuiltAt, readBuiltAt } = require('../src/build-info');

describe('resolveBuiltAt', () => {
  it('uses the clock in seconds', () => {
    assert.equal(resolveBuiltAt({}, 1764724800999), 1764724800);
  });

  it('prefers SOURCE_DATE_EPOCH', () => {
    assert.equal(resolveBuiltAt({ SOURCE_DATE_EPOCH: ' 1700000000\n' }, 1764724800000), 1700000000);
  });

  it('ignores a malformed SOURCE_DATE_EPOCH', () => {
    for (const value of ['', 'abc', '-1', '0', '1.5', '9007199254740991']) {
      assert.equal(resolveBuiltAt({ SOURCE_DATE_EPOCH: value }, 1764724800000), 1764724800, value);
    }
  });
});

describe('readBuiltAt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-info-'));
  const file = path.join(dir, 'build-info.json');

  it('reads the timestamp', () => {
    fs.writeFileSync(file, '{"builtAt":1764724800}\n');
    assert.equal(readBuiltAt(file), 1764724800);
  });

  it('returns null for a missing or malformed file', () => {
    assert.equal(readBuiltAt(path.join(dir, 'missing.json')), null);
    fs.writeFileSync(file, '{"builtAt":"2026-12-03"}');
    assert.equal(readBuiltAt(file), null);
    fs.writeFileSync(file, '{"builtAt":9007199254740991}');
    assert.equal(readBuiltAt(file), null);
    fs.writeFileSync(file, 'not json');
    assert.equal(readBuiltAt(file), null);
  });
});

// The workflow calls electron-builder directly instead of `pnpm app:dist`, so
// the build-info step has to be repeated there. Without it the released app
// would show "(build time unknown)" or a stale time.
describe('release workflow', () => {
  it('writes build-info before every electron-builder run', () => {
    const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'release.yml'), 'utf8');
    const runs = workflow.split('\n').filter((line) => /^\s*pnpm (exec electron-builder|run build-info)\b/.test(line));
    const builders = runs.filter((line) => line.includes('electron-builder'));
    assert.ok(builders.length >= 2, 'expected the macOS and Windows build steps');
    let seenBuildInfo = false;
    for (const line of runs) {
      if (line.includes('build-info')) seenBuildInfo = true;
      else {
        assert.ok(seenBuildInfo, `electron-builder without a preceding build-info: ${line.trim()}`);
        seenBuildInfo = false;
      }
    }
  });
});
