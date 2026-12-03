const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const {
  versionLine,
  localParts,
  formatBuildLine,
  cleanZone,
  dateCommandFor,
  parseDateOutput,
  buildLine
} = require('../src/about-info');

const EPOCH = 1764724800;

describe('versionLine', () => {
  it('has no "v" prefix', () => {
    assert.equal(versionLine('0.3.0'), 'Version 0.3.0');
  });
});

describe('formatBuildLine', () => {
  // Built from local values so the expectation does not depend on the
  // machine's time zone (CI runs in UTC).
  it('zero-pads and wraps in parentheses', () => {
    assert.equal(formatBuildLine(localParts(new Date(2026, 0, 3, 4, 5)), 'JST'), '(2026-01-03 04:05 JST)');
  });

  it('uses the 24-hour clock and drops seconds', () => {
    assert.equal(formatBuildLine(localParts(new Date(2026, 11, 3, 22, 20, 59)), 'PDT'), '(2026-12-03 22:20 PDT)');
  });

  it('omits the zone when there is none', () => {
    assert.equal(formatBuildLine(localParts(new Date(2026, 11, 3, 10, 20)), null), '(2026-12-03 10:20)');
  });
});

describe('cleanZone', () => {
  it('accepts letter and numeric abbreviations', () => {
    assert.equal(cleanZone('JST'), 'JST');
    assert.equal(cleanZone('+04'), '+04');
    assert.equal(cleanZone('-0330'), '-0330');
  });

  it('rejects anything else', () => {
    assert.equal(cleanZone(''), null);
    assert.equal(cleanZone('illegal option'), null);
    assert.equal(cleanZone('GMT+9'), null);
  });
});

describe('dateCommandFor', () => {
  it('uses BSD date on macOS and GNU date on Linux', () => {
    assert.deepEqual(dateCommandFor('darwin', EPOCH), ['/bin/date', ['-r', String(EPOCH), '+%Y-%m-%d %H:%M %Z']]);
    assert.deepEqual(dateCommandFor('linux', EPOCH), ['date', ['-d', `@${EPOCH}`, '+%Y-%m-%d %H:%M %Z']]);
    assert.equal(dateCommandFor('win32', EPOCH), null);
  });
});

describe('parseDateOutput', () => {
  it('reads the time and the zone', () => {
    assert.deepEqual(parseDateOutput('2026-12-03 10:20 JST\n'), {
      parts: { year: 2026, month: 12, day: 3, hours: 10, minutes: 20 },
      zone: 'JST'
    });
  });

  it('rejects unexpected output', () => {
    assert.equal(parseDateOutput(''), null);
    assert.equal(parseDateOutput('date: invalid date'), null);
    assert.equal(parseDateOutput('2026-12-03 10:20 GMT+9'), null);
  });
});

describe('buildLine', () => {
  it('takes the time and the zone from date', async () => {
    const calls = [];
    const run = async (file, args) => {
      calls.push([file, args]);
      return '2026-12-03 10:20 JST\n';
    };
    assert.equal(await buildLine(EPOCH, { platform: 'darwin', run }), '(2026-12-03 10:20 JST)');
    assert.deepEqual(calls, [dateCommandFor('darwin', EPOCH)]);
  });

  it('falls back to local time + Intl when date fails or prints garbage', async () => {
    const epoch = Math.floor(new Date(2026, 11, 3, 10, 20).getTime() / 1000);
    const failing = async () => {
      throw new Error('ENOENT');
    };
    const garbage = async () => 'no such option';
    for (const run of [failing, garbage]) {
      const line = await buildLine(epoch, { platform: 'linux', run });
      assert.match(line, /^\(2026-12-03 10:20( \S+)?\)$/);
    }
  });

  it('does not run date on Windows', async () => {
    const run = async () => {
      throw new Error('must not be called');
    };
    const epoch = Math.floor(new Date(2026, 11, 3, 10, 20).getTime() / 1000);
    assert.match(await buildLine(epoch, { platform: 'win32', run }), /^\(2026-12-03 10:20( \S+)?\)$/);
  });

  // Machine-dependent zone: only check the shape, and that it matches Date's
  // local time on this machine.
  it('works with the real date command here', async () => {
    const epoch = Math.floor(new Date(2026, 11, 3, 10, 20).getTime() / 1000);
    const line = await buildLine(epoch);
    assert.match(line, /^\(2026-12-03 10:20 \S{1,10}\)$/);
  });

  it('says so when the build time is unknown', async () => {
    assert.equal(await buildLine(null), '(build time unknown)');
  });
});
