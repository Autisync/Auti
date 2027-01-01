// Days when no cold email goes to a market: its public holidays, plus 24 December to 1 January everywhere, when
// businesses are closed or catching up and a cold email reads as careless. Fixed in code from each country's
// calendar (England and Wales for the UK). Follow-ups the owner approves are not held back by this.

const TZ = { uk: 'Europe/London', portugal: 'Europe/Lisbon', angola: 'Africa/Luanda', namibia: 'Africa/Windhoek' };

/** Easter Sunday (Gregorian), as [month 1-12, day]. */
export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

const iso = (d) => d.toISOString().slice(0, 10);
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const plus = (date, days) => new Date(date.getTime() + days * 864e5);
// The n-th (1-based) weekday wd (0 Sunday) of a month; n = -1 is the last one.
function nth(y, m, wd, n) {
  if (n > 0) { const first = utc(y, m, 1); return plus(first, ((wd - first.getUTCDay() + 7) % 7) + (n - 1) * 7); }
  const last = utc(y, m + 1, 0);
  return plus(last, -((last.getUTCDay() - wd + 7) % 7));
}
// UK rule: a holiday on a weekend moves to the next working day that is not already a holiday.
function substitute(dates) {
  const out = new Set();
  for (const d of dates.sort((a, b) => a - b)) {
    let x = d;
    while ([0, 6].includes(x.getUTCDay()) || out.has(iso(x))) x = plus(x, 1);
    out.add(iso(d)); out.add(iso(x));
  }
  return out;
}

/** Every public holiday of a market in a year, as a Set of 'YYYY-MM-DD'. Unknown market: an empty set. */
export function holidays(market, year) {
  const [em, ed] = easter(year);
  const sun = utc(year, em, ed);
  const fixed = (list) => list.map(([m, d]) => utc(year, m, d));
  let days = [];
  if (market === 'uk') {
    return substitute([utc(year, 1, 1), utc(year, 12, 25), utc(year, 12, 26)])
      .union(new Set([plus(sun, -2), plus(sun, 1), nth(year, 5, 1, 1), nth(year, 5, 1, -1), nth(year, 8, 1, -1)].map(iso)));
  }
  if (market === 'portugal') {
    days = [...fixed([[1, 1], [4, 25], [5, 1], [6, 10], [8, 15], [10, 5], [11, 1], [12, 1], [12, 8], [12, 25]]),
      plus(sun, -2), sun, plus(sun, 60)];
  } else if (market === 'angola') {
    days = [...fixed([[1, 1], [2, 4], [3, 8], [3, 23], [4, 4], [5, 1], [9, 17], [11, 2], [11, 11], [12, 25]]),
      plus(sun, -47), plus(sun, -2)];
  } else if (market === 'namibia') {
    days = [...fixed([[1, 1], [3, 21], [5, 1], [5, 4], [5, 25], [8, 26], [12, 10], [12, 25], [12, 26]]),
      plus(sun, -2), plus(sun, 1), plus(sun, 39)];
  }
  return new Set(days.map(iso));
}

/** Is `now` a day without cold email for this market, in the market's own time zone? */
export function quietDay(market, now = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ[market] || 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const [y, m, d] = day.split('-').map(Number);
  if ((m === 12 && d >= 24) || (m === 1 && d === 1)) return true;
  return holidays(market, y).has(day);
}
