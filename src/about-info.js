// Text for the About window:
//
//   Version 0.3.0
//   (2026-12-03 10:20 JST)
//
// The second line is the build time in the local time zone of the machine
// showing it, followed by that zone's abbreviation at that instant (so `PDT`
// in summer, `PST` in winter). Kept free of `electron` so it can be tested.

const { execFile } = require('node:child_process');

function versionLine(version) {
  return `Version ${version}`;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

// Local wall-clock fields of `date` (Date's own local-time getters).
function localParts(date) {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hours: date.getHours(),
    minutes: date.getMinutes()
  };
}

// `parts` are local wall-clock fields; `zone` is the abbreviation. Pure, so the
// tests do not depend on the machine's time zone.
function formatBuildLine({ year, month, day, hours, minutes }, zone) {
  const stamp = `${year}-${pad2(month)}-${pad2(day)} ${pad2(hours)}:${pad2(minutes)}`;
  return zone ? `(${stamp} ${zone})` : `(${stamp})`;
}

// Letters (JST, PDT), or a numeric zone where tzdata has no letters (+04,
// -0330). Anything else from the subprocess is discarded.
function cleanZone(value) {
  const zone = String(value || '').trim();
  return /^[A-Za-z]{2,6}$|^[+-]\d{2,4}$/.test(zone) ? zone : null;
}

// `Intl` names depend on the display locale: an English-language Mac in
// Asia/Tokyo gets `GMT+9`, not `JST`. Used only where the OS has no tzdata
// abbreviation (Windows) or `date` failed.
function intlZoneName(date) {
  try {
    const part = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName');
    return part ? part.value : null;
  } catch {
    return null;
  }
}

// The `date` invocation that prints the local time and the tzdata
// abbreviation (`tm_zone`) at `epoch`, or null where there is none (Windows).
// BSD date (macOS) takes `-r <seconds>`; GNU date (Linux) takes `-d @<seconds>`.
// The time and the zone come from the same call so they cannot disagree (Node
// and the C library can read an unusual TZ value differently).
const DATE_FORMAT = '+%Y-%m-%d %H:%M %Z';
function dateCommandFor(platform, epoch) {
  if (platform === 'darwin') return ['/bin/date', ['-r', String(epoch), DATE_FORMAT]];
  if (platform === 'linux') return ['date', ['-d', `@${epoch}`, DATE_FORMAT]];
  return null;
}

// Parses `date`'s output; null for anything unexpected.
function parseDateOutput(output) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}) (\S+)$/.exec(String(output || '').trim());
  if (!match) return null;
  const zone = cleanZone(match[6]);
  if (!zone) return null;
  const [year, month, day, hours, minutes] = match.slice(1, 6).map(Number);
  return { parts: { year, month, day, hours, minutes }, zone };
}

function runFile(file, args) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: 2000, windowsHide: true }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

// The build line for `epoch` (Unix seconds). On macOS and Linux both the local
// time and the abbreviation come from tzdata via `date`, so the zone does not
// depend on the display language. Windows (no tzdata abbreviation), or a
// failing / unexpected `date`, falls back to Date's local time + `Intl`.
async function buildLine(epoch, { platform = process.platform, run = runFile } = {}) {
  if (epoch == null) return '(build time unknown)';
  const command = dateCommandFor(platform, epoch);
  if (command) {
    try {
      const parsed = parseDateOutput(await run(command[0], command[1]));
      if (parsed) return formatBuildLine(parsed.parts, parsed.zone);
    } catch {
      // fall through to Intl
    }
  }
  const date = new Date(epoch * 1000);
  return formatBuildLine(localParts(date), intlZoneName(date));
}

module.exports = {
  versionLine,
  localParts,
  formatBuildLine,
  cleanZone,
  intlZoneName,
  dateCommandFor,
  parseDateOutput,
  buildLine
};
