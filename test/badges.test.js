// Run with `node --test`. Lives outside api/ because every file there becomes a Vercel route.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const call = async (name, req = {}) => {
  const res = { headers: {} };
  res.setHeader = (key, value) => { res.headers[key] = value; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; };
  res.send = (body) => { res.body = body; };
  res.redirect = (code, url) => { res.statusCode = code; res.location = url; };
  await require(`../api/${name}`)(req, res);
  return res;
};

const assertBadge = (res) => {
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body.schemaVersion, 1);
  for (const key of ['label', 'message', 'color']) assert.ok(res.body[key], `${key} is empty`);
  // shields.io reads the cache length from the JSON, Vercel from the header
  assert.strictEqual(res.headers['Cache-Control'], `public, max-age=0, s-maxage=${res.body.cacheSeconds}`);
};

const withFetch = async (fake, fn) => {
  const realFetch = global.fetch;
  global.fetch = fake;
  try { await fn(); } finally { global.fetch = realFetch; }
};

// Math.random returns the given values in order
const mockRandom = (t, ...values) => {
  let i = 0;
  t.mock.method(Math, 'random', () => values[i++]);
};

test('language and coffee return shields endpoint JSON', async () => {
  for (const name of ['language', 'coffee']) assertBadge(await call(name));
});

// Lviv is UTC+2 in winter and UTC+3 in summer; 5 Jan 2026 is a Monday
const kyivWinter = (day, hour, minute = 0) => Date.UTC(2026, 0, day, hour - 2, minute);

test('uptime workday starts between 09:00 and 12:00 and lasts 4 to 12 hours', () => {
  const workday = require('../api/_workday');
  const days = Array.from({ length: 366 }, (_, i) => workday(20454 + i));
  for (const { start, length } of days) {
    assert.ok(start >= 9 * 60 && start <= 12 * 60, `start ${start}`);
    assert.ok(length >= 4 * 60 && length <= 12 * 60, `length ${length}`);
  }
  assert.ok(new Set(days.map(({ start }) => start)).size > 100, 'start barely changes between days');
  assert.ok(new Set(days.map(({ length }) => length)).size > 100, 'length barely changes between days');
});

test('uptime follows the workday of the Lviv date', async (t) => {
  const clock = require('../api/_clock');
  const workday = require('../api/_workday');
  t.mock.method(Date, 'now', () => 0);
  const hm = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);

  // a long and a short day, so both last-stretch messages are covered
  const midnights = Array.from({ length: 60 }, (_, i) => kyivWinter(6 + i, 0));
  const long = midnights.find((m) => workday(clock(m).day).length >= 10 * 60);
  const short = midnights.find((m) => workday(clock(m).day).length < 10 * 60);
  for (const midnight of [long, short]) {
    const { start, length } = workday(clock(midnight).day);
    const half = Math.ceil(length / 2);
    const late = Math.ceil(length * 0.8);
    const [lastStretch, lastColor] = length >= 10 * 60 ? ['send help', 'critical'] : ['running on fumes', 'orange'];
    // [minutes after midnight, message, color]
    const cases = [
      [start - 1, 'chilling (offline)', 'blue'],
      [start, '0m (fresh)', 'brightgreen'],
      [start + 59, '59m (fresh)', 'brightgreen'],
      [start + 60, '1h 0m', 'green'],
      [start + half, `${hm(half)} (needs coffee)`, 'yellow'],
      [start + late, `${hm(late)} (${lastStretch})`, lastColor],
      [start + length - 30, `${hm(length - 30)} (wrapping up)`, 'blue'],
      [start + length, `logged off after ${hm(length)}`, 'lightgrey'],
      [24 * 60 - 1, `logged off after ${hm(length)}`, 'lightgrey'],
    ];
    for (const [minutes, message, color] of cases) {
      Date.now.mock.mockImplementation(() => midnight + minutes * 60 * 1000);
      const res = await call('uptime');
      assertBadge(res);
      assert.deepStrictEqual([res.body.message, res.body.color], [message, color], `workday ${start}+${length}, at ${minutes}`);
    }
  }
});

test('mood picks every mood on a plain day', async (t) => {
  const { MOODS } = require('../api/mood');
  // Tuesday noon; every workday starts by 12:00 and lasts at least 4 hours, so noon is always work time
  t.mock.method(Date, 'now', () => kyivWinter(6, 12));
  for (let i = 0; i < MOODS.length; i++) {
    mockRandom(t, (i + 0.5) / MOODS.length);
    const res = await call('mood');
    assertBadge(res);
    assert.strictEqual(res.body.message, MOODS[i].message);
    Math.random.mock.restore();
  }
});

test('mood picks day moods half the time on their days', async (t) => {
  const { MOODS, DAY_MOODS } = require('../api/mood');
  t.mock.method(Date, 'now', () => 0);
  // 5 Jan 2026 is a Monday, so day 5 + i is Mon..Sun
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (const [weekday, moods] of Object.entries(DAY_MOODS)) {
    Date.now.mock.mockImplementation(() => kyivWinter(5 + weekdays.indexOf(weekday), 12));
    mockRandom(t, 0.25, 0);
    assert.strictEqual((await call('mood')).body.message, moods[0].message, weekday);
    Math.random.mock.restore();
    mockRandom(t, 0.75, 0);
    assert.strictEqual((await call('mood')).body.message, MOODS[0].message, weekday);
    Math.random.mock.restore();
  }
});

test('mood switches to evening moods after the workday', async (t) => {
  const clock = require('../api/_clock');
  const workday = require('../api/_workday');
  const { MOODS, EVENING_MOODS } = require('../api/mood');
  t.mock.method(Date, 'now', () => 0);
  const midnight = kyivWinter(6, 0); // a Tuesday, no day moods
  const { start, length } = workday(clock(midnight).day);
  const moodAt = async (minutes, ...randoms) => {
    Date.now.mock.mockImplementation(() => midnight + minutes * 60 * 1000);
    mockRandom(t, ...randoms);
    const res = await call('mood');
    Math.random.mock.restore();
    assertBadge(res);
    return res.body.message;
  };

  assert.strictEqual(await moodAt(start + length - 1, 0), MOODS[0].message);
  for (let i = 0; i < EVENING_MOODS.length; i++) {
    assert.strictEqual(await moodAt(start + length, (i + 0.5) / EVENING_MOODS.length), EVENING_MOODS[i].message);
  }
  // past midnight, before falling asleep at 01:00
  assert.strictEqual(await moodAt(24 * 60 + 30, 0), EVENING_MOODS[0].message);
  // morning before the workday starts is not evening
  assert.strictEqual(await moodAt(start - 1, 0), MOODS[0].message);
});

test('mood is asleep from 01:00 to 08:00', async (t) => {
  t.mock.method(Date, 'now', () => kyivWinter(7, 3));
  const res = await call('mood');
  assertBadge(res);
  assert.strictEqual(res.body.message, 'asleep (probably)');
});

test('language list has an article and a valid logo slug for each entry', () => {
  const { LANGUAGES } = require('../api/language');
  for (const [name, article, logo] of LANGUAGES) {
    assert.match(article, /^\S+$/, name);
    if (logo !== undefined) assert.match(logo, /^[a-z0-9]+$/, name);
  }
  assert.strictEqual(new Set(LANGUAGES.map(([name]) => name)).size, LANGUAGES.length, 'duplicate language');
});

test('language stays the same within an hour', async (t) => {
  const hourStart = Date.UTC(2026, 0, 1, 12);
  t.mock.method(Date, 'now', () => hourStart);
  const first = (await call('language')).body.message;
  Date.now.mock.mockImplementation(() => hourStart + 3599 * 1000);
  const last = (await call('language')).body;
  assert.strictEqual(last.message, first);
  // cached until the hour ends
  assert.strictEqual(last.cacheSeconds, 1);
});

test('language link redirects to Wikipedia', async (t) => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 0, 1, 12));
  const res = await call('language', { query: { go: '' } });
  assert.strictEqual(res.statusCode, 302);
  assert.match(res.location, /^https:\/\/en\.wikipedia\.org\/wiki\/\S+$/);
});

test('coffee counts 1000 cups a year since 3 Feb 2014', async (t) => {
  t.mock.method(Date, 'now', () => Date.UTC(2014, 1, 3) + 365.25 * 24 * 60 * 60 * 1000);
  assert.strictEqual((await call('coffee')).body.message, '1,000 cups');
});

test('codewars colors the badge by rank', () => withFetch(
  async () => ({ ok: true, json: async () => ({
    codeChallenges: { totalCompleted: 42 },
    ranks: { overall: { name: '1 kyu', color: 'purple' } },
  }) }),
  async () => {
    const res = await call('codewars');
    assertBadge(res);
    assert.strictEqual(res.body.message, '42 kata solved (1 kyu)');
    assert.strictEqual(res.body.color, '866cc7');
  },
));

test('codewars falls back when the API is down', () => withFetch(
  async () => ({ ok: false, status: 503 }),
  async () => {
    const realError = console.error;
    console.error = () => {};
    try {
      const res = await call('codewars');
      assertBadge(res);
      assert.strictEqual(res.body.message, 'unavailable');
      assert.strictEqual(res.body.cacheSeconds, 300);
    } finally { console.error = realError; }
  },
));

test('codewars handles a response without ranks or challenges', () => withFetch(
  async () => ({ ok: true, json: async () => ({}) }),
  async () => {
    const res = await call('codewars');
    assertBadge(res);
    assert.strictEqual(res.body.message, '0 kata solved (unranked)');
    assert.strictEqual(res.body.color, 'lightgrey');
  },
));

test('language link is cached until the hour ends', async (t) => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 0, 1, 12, 59, 30));
  const res = await call('language', { query: { go: '' } });
  assert.strictEqual(res.headers['Cache-Control'], 'public, max-age=0, s-maxage=30');
});

// every image the terminal is cut into, in both widths
const terminalImages = () => {
  const { PARTS, LINKS } = require('../api/terminal');
  return Object.keys(PARTS).filter((part) => !(part in LINKS)).flatMap((part) => [{ part }, { part, narrow: '' }]);
};
const repo = (name, description, extra) => ({ name, description, fork: false, archived: false, ...extra });
const REPOS = [
  repo('sppy', 'Synchronized video watching: a Syncplay alternative'),
  repo('vlukyanets', 'This README'),
  repo('undescribed', null),
  repo('forked', 'A fork', { fork: true }),
  repo('old', 'Archived', { archived: true }),
  repo('a-repository-with-a-very-long-name', 'C++ & <templates> in a description far too long to fit into one line of the terminal'),
];
const PNG = Buffer.from('89504e470d0a1a0a00', 'hex');
const apisUp = async (url) => ({ ok: true, arrayBuffer: async () => PNG, json: async () => (String(url).includes('api.github.com') ? REPOS : {
  codeChallenges: { totalCompleted: 42 },
  ranks: { overall: { name: '1 kyu', color: 'purple' } },
}) });

test('terminal parts are SVG images with one width per layout', (t) => withFetch(apisUp, async () => {
  t.mock.method(console, 'error', () => {});
  for (const query of terminalImages()) {
    const res = await call('terminal', { query });
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.headers['Content-Type'], 'image/svg+xml; charset=utf-8');
    assert.match(res.headers['Cache-Control'], /^public, max-age=0, s-maxage=\d+$/);
    const width = query.narrow === undefined ? 760 : 360;
    assert.match(res.body, new RegExp(`^<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="\\d+"`));
    assert.doesNotMatch(res.body, /undefined|NaN/);
  }
}));

test('terminal shows what the badges say', (t) => withFetch(apisUp, async () => {
  t.mock.method(Date, 'now', () => kyivWinter(6, 23, 59));
  t.mock.method(Math, 'random', () => 0);
  const svg = (await call('terminal', { query: { part: 'intro' } })).body;
  for (const name of ['uptime', 'mood', 'coffee', 'codewars']) {
    const { message } = (await call(name)).body;
    assert.ok(svg.includes(`>${message}<`), `${name}: ${message}`);
  }
  const bar = (await call('terminal', { query: { part: 'bar' } })).body;
  assert.ok(bar.includes((await call('language')).body.message));
}));

test('terminal escapes text and shortens what does not fit a phone', (t) => withFetch(apisUp, async () => {
  // Monday noon, the second Monday mood: the longest one, with an apostrophe
  t.mock.method(Date, 'now', () => kyivWinter(5, 12));
  mockRandom(t, 0, 0.99, 0, 0.99);
  assert.ok((await call('terminal', { query: {} })).body.includes('>catching up on the weekend&#39;s CI failures<'));
  assert.ok((await call('terminal', { query: { narrow: '' } })).body.includes('>catching up on the weekend&#39;s…<'));
}));

test('terminal bar is cached no longer than the language of the hour', async (t) => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 0, 1, 12, 59, 30));
  assert.strictEqual((await call('terminal', { query: { part: 'bar' } })).headers['Cache-Control'], 'public, max-age=0, s-maxage=30');
});

test('terminal shows the whole stack and every phrase in both layouts', async () => {
  const { STACK, PHRASES } = require('../api/terminal');
  for (const query of [{ part: 'stack' }, { part: 'stack', narrow: '' }]) {
    const { body } = await call('terminal', { query });
    for (const item of Object.values(STACK).flat()) assert.ok(body.includes(item), item);
    for (const phrase of PHRASES) assert.ok(body.includes(`>${phrase}<`), phrase);
  }
});

test('terminal link tiles embed their icons', async () => {
  const { LINKS } = require('../api/terminal');
  for (const [part, { label }] of Object.entries(LINKS)) {
    for (const query of [{ part }, { part, narrow: '' }]) {
      const res = await call('terminal', { query });
      assert.strictEqual(res.statusCode, 200);
      assert.match(res.body, /href="data:image\/(png|svg\+xml);base64,[\w+/=]{100,}"/, part);
      assert.ok(res.body.includes(`<title>${label}</title>`), part);
    }
  }
});

test('terminal has a readable color for every badge color', (t) => withFetch(apisUp, async () => {
  const { BADGE_COLORS } = require('../api/terminal');
  const { MOODS, DAY_MOODS, EVENING_MOODS } = require('../api/mood');
  const { RANK_COLORS } = require('../api/codewars');
  const colors = [...MOODS, ...Object.values(DAY_MOODS).flat(), ...EVENING_MOODS].map(({ color }) => color);
  for (const color of [...colors, ...Object.values(RANK_COLORS), 'green', (await call('coffee')).body.color]) {
    assert.match(BADGE_COLORS[color] ?? '', /^#[0-9a-f]{6}$/, color);
  }
}));

test('terminal answers 404 for an unknown part', async () => {
  for (const part of ['nope', 'constructor']) {
    assert.strictEqual((await call('terminal', { query: { part } })).statusCode, 404);
  }
});

test('terminal lists described repositories of its own, latest push first', (t) => withFetch(apisUp, async () => {
  // an hour apart from other tests, so the remembered list is out of date
  t.mock.method(Date, 'now', () => Date.UTC(2027, 0, 1));
  const project = async (n) => (await call('terminal', { query: { part: `project${n}` } })).body;
  const go = async (n) => (await call('terminal', { query: { go: `project${n}` } })).location;
  assert.match(await project(1), />sppy\/<.*>Synchronized video watching</);
  assert.strictEqual(await go(1), 'https://github.com/vlukyanets/sppy');
  const long = await project(2);
  assert.match(long, />a-repository-with-a…\/</);
  assert.match(long, />C\+\+ &#38; &#60;templates&#62; in a description[^<]*…</);
  assert.strictEqual(await go(2), 'https://github.com/vlukyanets/a-repository-with-a-very-long-name');
  // a slot without a project is a thin strip of background
  assert.match(await project(3), /height="1"/);
  assert.strictEqual(await go(3), 'https://github.com/vlukyanets?tab=repositories');
}));

test('terminal keeps the last project list when GitHub is down', async (t) => {
  const { forget } = require('../api/_projects');
  const down = async () => ({ ok: false, status: 403 });
  const first = async () => (await call('terminal', { query: { part: 'project1' } }));
  t.mock.method(console, 'error', () => {});
  t.mock.method(Date, 'now', () => Date.UTC(2028, 0, 1));
  forget();
  await withFetch(down, async () => {
    const res = await first();
    assert.match(res.body, /project list unavailable/);
    assert.strictEqual(res.headers['Cache-Control'], 'public, max-age=0, s-maxage=300');
    assert.strictEqual((await call('terminal', { query: { go: 'project1' } })).location, 'https://github.com/vlukyanets?tab=repositories');
  });
  await withFetch(apisUp, async () => assert.match((await first()).body, />sppy\/</));
  Date.now.mock.mockImplementation(() => Date.UTC(2028, 0, 2));
  await withFetch(down, async () => assert.match((await first()).body, />sppy\/</));
});

test('terminal embeds the banners and survives without them', async (t) => {
  t.mock.method(console, 'error', () => {});
  const SVG = Buffer.from('  <svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const sends = (data) => async () => ({ ok: true, arrayBuffer: async () => data });
  const page = sends(Buffer.from('<html><svg></svg>blocked</html>'));
  for (const [part, file, type, image] of [['euler', 'euler.png', 'png', PNG], ['codewarsbadge', 'codewars.svg', 'svg+xml', SVG]]) {
    require('../api/_banners').forget();
    const get = () => call('terminal', { query: { part } });
    const embedded = `href="data:image/${type};base64,${image.toString('base64')}"`;
    for (const broken of [async () => ({ ok: false, status: 403 }), page]) {
      await withFetch(broken, async () => {
        const res = await get();
        assert.match(res.body, /(progress|rank) unavailable/);
        assert.strictEqual(res.headers['Cache-Control'], 'public, max-age=0, s-maxage=300');
      });
    }
    await withFetch(sends(image), async () => {
      const res = await get();
      assert.ok(res.body.includes(embedded), part);
      assert.ok(res.body.includes(`icat ${file}<`), part);
      assert.strictEqual(res.headers['Cache-Control'], 'public, max-age=0, s-maxage=3600');
    });
    // the last banner stays, but is retried soon
    await withFetch(page, async () => {
      const res = await get();
      assert.ok(res.body.includes(embedded), part);
      assert.strictEqual(res.headers['Cache-Control'], 'public, max-age=0, s-maxage=300');
    });
  }
});

test('README uses existing terminal parts', () => {
  const { PARTS } = require('../api/terminal');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  for (const [, part] of readme.matchAll(/api\/terminal\?(?:part|go)=(\w+)/g)) assert.ok(part in PARTS, part);
});

test('README shows every link tile in one row', () => {
  const { LINKS } = require('../api/terminal');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const tiles = [...readme.matchAll(/width="([\d.]+)%" src="[^"]*part=(\w+)"/g)].filter(([, , part]) => part in LINKS);
  assert.deepStrictEqual(tiles.map(([, , part]) => part), Object.keys(LINKS));
  // the tiles must fill the row without wrapping
  const sum = tiles.reduce((total, [, width]) => total + Number(width), 0);
  assert.ok(sum <= 100 && sum > 99.9, `tiles take ${sum}%`);
});

test('README badges and the weekly link check use existing endpoints', () => {
  const root = path.join(__dirname, '..');
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const endpoints = (text) => [...new Set([...text.matchAll(/vlukyanets\.vercel\.app\/api\/(\w+)/g)].map((m) => m[1]))].sort();
  const routes = fs.readdirSync(path.join(root, 'api'))
    .filter((file) => file.endsWith('.js') && !file.startsWith('_'))
    .map((file) => file.slice(0, -3))
    .sort();

  // a new endpoint is merged before its README badge, so README may lag behind
  const readme = read('README.md');
  for (const name of endpoints(readme)) assert.ok(routes.includes(name), `README uses missing api/${name}.js`);
  // shields.io takes the longest of the URL and JSON cacheSeconds, so a URL value would override the endpoint's
  assert.doesNotMatch(readme, /cacheSeconds=/, 'set cacheSeconds in the endpoint, not the README badge URL');
  assert.deepStrictEqual(endpoints(read('.github/workflows/links.yml')), routes, 'links.yml endpoints differ from api/');
});
