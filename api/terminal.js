// The README terminal as SVG. Links inside an image don't work on GitHub, so the terminal is cut
// into parts that README stacks without gaps: ?part=intro, project1 to project5, stack,
// one tile per profile link, euler, codewarsbadge and bar.
// The project list is live, so README links each project slot to ?go=project1 etc.
// ?narrow is the phone layout. Dark in both GitHub themes, like a terminal.
const fs = require('node:fs');
const path = require('node:path');
const banner = require('./_banners');
const projects = require('./_projects');

const BADGES = {
  uptime: require('./uptime'),
  mood: require('./mood'),
  coffee: require('./coffee'),
  codewars: require('./codewars'),
  language: require('./language'),
};

const CACHE_SECONDS = 300;
const BANNER_CACHE_SECONDS = 3600; // progress changes rarely
const SLOTS = 5;
const MAX_NAME = 20;
const WIDE = { width: 760, font: 15, margin: 28, value: 360, maxChars: 42 };
const NARROW = { width: 360, font: 14, margin: 16, value: 100, maxChars: 30 };

const COLORS = {
  background: '#11151c', border: '#3a4250', text: '#e6e9ee', dim: '#a3abb8',
  green: '#97c459', teal: '#5dcaa5', amber: '#fac775', onGreen: '#173404',
};

// badge colors, lightened where needed to read on the dark background
const BADGE_COLORS = {
  brightgreen: '#7ee04b', green: '#97c459', yellow: '#e6cf4a', orange: '#f5a35c', red: '#f0806a', critical: '#f0806a',
  blue: '#6cb6ff', blueviolet: '#c297ff', lightgrey: '#a3abb8',
  '6f4e37': '#cfa27f', // coffee
  // Codewars ranks
  e6e6e6: '#e6e6e6', ecb613: '#ecb613', '3c7ebb': '#6cb6ff', '866cc7': '#b19cec', 333333: '#a3abb8', b1361e: '#f0806a',
};

const STACK = {
  langs: ['C', 'C++', 'Python', 'C#', 'Rust', 'JavaScript', 'TypeScript', 'Kotlin'],
  frameworks: ['React', 'Next.js', 'ASP.NET Core', 'Tokio', 'Entity Framework', 'Jetpack Compose', 'Android'],
  tools: ['Bash', 'Linux', 'Git', 'Docker', 'Kubernetes', 'Ansible', 'GitHub Actions', 'CMake', 'PostgreSQL', 'Redis'],
  editors: ['Vim', 'JetBrains', 'Visual Studio', 'VS Code'],
  ai: ['Claude', 'Gemini', 'LM Studio'],
};

// shown one at a time
const PHRASES = [
  'Enjoys teaching and mentoring',
  'C/C++ veteran (been in it way too long)',
  'Average Python enjoyer',
  'Currently investigating Rust',
  'Docker enthusiast',
  'Always debugging something',
  'Solving Project Euler problems',
  'Former competitive programmer',
  'Trusts neither words nor clean commit history',
  'Pair programming with an LLM',
  'I use Arch Linux BTW',
  'Happy father of dogs and parrots',
];
const PHRASE_SECONDS = 3;

// An image can't load other files on GitHub, so the icons are embedded.
// vercel.json includes assets/ in the function.
const icon = (file) => {
  const type = file.endsWith('.svg') ? 'svg+xml' : 'png';
  return `data:image/${type};base64,${fs.readFileSync(path.join(__dirname, '../assets', file)).toString('base64')}`;
};
const LINKS = {
  linkedin: { label: 'LinkedIn', icon: icon('linkedin-icon.svg') },
  gitlab: { label: 'GitLab', icon: icon('gitlab-icon.svg') },
  projecteuler: { label: 'Project Euler', icon: icon('projecteuler-icon.png') },
  codewars: { label: 'Codewars', icon: icon('codewars-icon.svg') },
  spoj: { label: 'SPOJ', icon: icon('spoj-icon.svg') },
  rosalind: { label: 'Rosalind', icon: icon('rosalind-icon.png') },
  uoi: { label: 'UOI', icon: icon('uoi-icon.png') },
};

const LOGO = [
  '       /\\',
  '      /  \\',
  '     /\\   \\',
  '    /      \\',
  '   /   ,,   \\',
  '  /   |  |  -\\',
  ' /_-\'\'    \'\'-_\\',
];

// what a badge says now, without going through HTTP
const read = async (name) => {
  let badge;
  const res = { setHeader() {}, status: () => res, json: (body) => { badge = body; } };
  await BADGES[name]({}, res);
  return badge;
};

const escape = (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const text = (x, y, color, content, attributes = '') =>
  `<text x="${x}" y="${y}" fill="${COLORS[color] ?? color}" xml:space="preserve" ${attributes}>${escape(content)}</text>`;
const prompt = ({ margin }, y, command) =>
  `<text x="${margin}" y="${y}" fill="${COLORS.text}" xml:space="preserve"><tspan fill="${COLORS.green}">valentin@lviv</tspan> ~ $ ${command}</text>`;

const svg = ({ width, font }, height, label, body, style = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" font-family="ui-monospace,'SF Mono',Menlo,Consolas,'DejaVu Sans Mono',monospace" font-size="${font}"><title>${escape(label)}</title><style>.cursor{animation:blink 1.1s steps(1) infinite}@keyframes blink{50%{opacity:0}}@media (prefers-reduced-motion:reduce){.cursor{animation:none}}${style}</style>${body}</svg>`;

// background with side borders; the first part rounds the top, the last one the bottom
const panel = ({ width }, height, { top = 0, bottom = 0 } = {}) => {
  // the rounded end that isn't drawn is pushed outside the image
  const y = top ? 0.5 : -20;
  const end = bottom ? height - 0.5 : height + 20;
  return `<rect x="0.5" y="${y}" width="${width - 1}" height="${end - y}" rx="10" fill="${COLORS.background}" stroke="${COLORS.border}"/>`;
};

const intro = async (layout) => {
  const [uptime, mood, coffee, codewars] = await Promise.all(['uptime', 'mood', 'coffee', 'codewars'].map(read));
  const rows = [
    ['role', 'Software Engineer'],
    ['os', 'Arch Linux, btw'],
    ['into', 'Rust, Android, Claude skills'],
    ['ask', 'me about C/C++'],
    ['pets', 'dogs and parrots'],
    ['uptime', uptime.message, uptime.color],
    ['mood', mood.message, mood.color],
    ['coffee', coffee.message, coffee.color],
    ['codewars', codewars.message, codewars.color],
  ];
  const narrow = layout === NARROW;
  const logoX = narrow ? 112 : 56;
  const logoY = narrow ? 74 : 130;
  const nameY = narrow ? 230 : 82;
  const nameX = narrow ? layout.margin : 260;
  const rowsY = nameY + 30;
  const height = rowsY + rows.length * 24 + 42;
  return svg(layout, height, 'Valentin Lukyanets, Software Engineer', [
    panel(layout, height, { top: 1 }),
    prompt(layout, 36, 'fastfetch'),
    ...LOGO.map((line, i) => text(logoX, logoY + i * 20, 'teal', line, 'font-weight="700"')),
    text(nameX, nameY, 'text', 'Valentin Lukyanets', `font-size="${narrow ? 22 : 26}" font-weight="700"`),
    ...rows.flatMap(([key, value, color], i) => [
      text(nameX, rowsY + i * 24, 'green', key),
      text(layout.value, rowsY + i * 24, BADGE_COLORS[color] ?? 'text', shorten(value, layout.maxChars)),
    ]),
    prompt(layout, height - 14, 'ls projects/'),
  ].join(''));
};

// the part of a description before the details: up to the first colon, full stop or dash
const summary = (description) => description.split(/[:.](?:\s|$)|\s[-–—]\s/)[0];

const project = (index) => async (layout) => {
  const list = await projects();
  const narrow = layout === NARROW;
  const row = (label, name, description) => {
    const height = narrow ? 48 : 30;
    // one column for all slots, as wide as the longest name shown
    const longest = Math.max(8, ...(list ?? []).slice(0, SLOTS).map((item) => Math.min(item.name.length, MAX_NAME)));
    const x = layout.margin + (longest + 3) * layout.font * 0.6;
    const maxChars = Math.floor((layout.width - layout.margin - (narrow ? layout.margin : x)) / (narrow ? 7.3 : 9.1));
    return svg(layout, height, label, [
      panel(layout, height),
      text(layout.margin, 20, 'amber', name, 'text-decoration="underline"'),
      narrow
        ? text(layout.margin, 39, 'dim', shorten(description, maxChars), 'font-size="12"')
        : text(x, 20, 'dim', shorten(description, maxChars)),
    ].join(''));
  };
  if (!list && index === 0) return row('Project list unavailable', 'all/', 'project list unavailable, see GitHub');
  const item = list?.[index];
  if (!item) return svg(layout, 1, 'No project', panel(layout, 1));
  return row(`${item.name}: ${item.description}`, `${shorten(item.name, MAX_NAME)}/`, summary(item.description));
};

// items joined with commas into lines of at most `max` characters
const wrap = (items, max) => items.reduce((lines, item, i) => {
  const word = i < items.length - 1 ? `${item},` : item;
  const line = lines.at(-1);
  if (line && line.length + 1 + word.length <= max) lines[lines.length - 1] = `${line} ${word}`;
  else lines.push(word);
  return lines;
}, []);

const stack = async (layout) => {
  const narrow = layout === NARROW;
  const valueX = narrow ? 110 : 150;
  const maxChars = Math.floor((layout.width - layout.margin - valueX) / (layout.font * 0.61));
  let y = 60;
  const rows = Object.entries(STACK).flatMap(([key, items]) => [
    text(layout.margin, y, 'green', key),
    ...wrap(items, maxChars).map((line) => {
      const row = text(valueX, y, 'text', line);
      y += 24;
      return row;
    }),
  ]);
  const promptY = y + 18;
  const linksY = promptY + 62;
  const height = linksY + 10;
  const total = PHRASES.length * PHRASE_SECONDS;
  return svg(layout, height, `Stack: ${Object.values(STACK).flat().join(', ')}`, [
    panel(layout, height),
    prompt(layout, 32, 'cat stack.txt'),
    ...rows,
    prompt(layout, promptY, 'fortune'),
    ...PHRASES.map((phrase, i) => text(layout.margin, promptY + 26, 'amber', phrase,
      `class="phrase${i ? '' : ' first'}" style="animation-delay:${i * PHRASE_SECONDS}s"${narrow ? ' font-size="12"' : ''}`)),
    prompt(layout, linksY, 'ls links/'),
  ].join(''), `.phrase{opacity:0;animation:phrase ${total}s step-end infinite}@keyframes phrase{0%{opacity:1}${(100 / PHRASES.length).toFixed(3)}%{opacity:0}}@media (prefers-reduced-motion:reduce){.phrase{animation:none}.first{opacity:1}}`);
};

// tiles stand side by side in README, so only the outer ones have a border
const link = (name, index, { length }) => async (layout) => {
  const narrow = layout === NARROW;
  const [width, height, size] = narrow ? [52, 44, 30] : [108, 76, 36];
  const { label, icon: href } = LINKS[name];
  const border = (x) => `<path d="M${x} 0V${height}" stroke="${COLORS.border}"/>`;
  return svg({ width, font: 12 }, height, label, [
    `<rect width="${width}" height="${height}" fill="${COLORS.background}"/>`,
    index === 0 ? border(0.5) : '',
    index === length - 1 ? border(width - 0.5) : '',
    `<image x="${(width - size) / 2}" y="8" width="${size}" height="${size}" href="${href}"/>`,
    narrow ? '' : text(width / 2, 64, 'dim', label, 'text-anchor="middle"'),
  ].join(''));
};

// a banner the site draws itself, under its own command
const siteBanner = ({ name, file, label, size: [fullWidth, fullHeight], missing }) => async (layout) => {
  const { href, fresh } = await banner(name);
  // scaled down when it is wider than a phone
  const width = Math.min(fullWidth, layout.width - 2 * layout.margin);
  const imageHeight = (width * fullHeight) / fullWidth;
  const height = href ? Math.ceil(38 + imageHeight + 6) : 62;
  const body = svg(layout, height, label, [
    panel(layout, height),
    prompt(layout, 24, `icat ${file}`),
    href
      ? `<image x="${layout.margin}" y="38" width="${width}" height="${imageHeight}" href="${href}"/>`
      : text(layout.margin, 50, 'dim', missing),
  ].join(''));
  return { body, cacheSeconds: fresh ? BANNER_CACHE_SECONDS : CACHE_SECONDS };
};

const eulerBanner = siteBanner({
  name: 'euler', file: 'euler.png', label: 'Project Euler progress', size: [200, 60],
  missing: 'progress unavailable, see Project Euler',
});
const codewarsBanner = siteBanner({
  name: 'codewars', file: 'codewars.svg', label: 'Codewars rank', size: [400, 40],
  missing: 'rank unavailable, see Codewars',
});

// one period past the right edge, so the wave can slide by it without a seam
const wave = (width, y, amplitude, height) => {
  const half = width / 4;
  let path = `M0 ${y}q${half / 2} ${-amplitude} ${half} 0`;
  for (let x = half; x < width * 1.5; x += half) path += `t${half} 0`;
  return `${path}V${height}H0Z`;
};

const bar = async (layout) => {
  const { message, cacheSeconds } = await read('language');
  const height = 104;
  const barY = height - 28;
  const cursorX = layout.margin + 18 * layout.font * 0.6;
  const body = svg(layout, height, `Language of the hour: ${message}`, [
    panel(layout, height, { bottom: 1 }),
    prompt(layout, 24, ''),
    `<rect class="cursor" x="${cursorX}" y="11" width="9" height="17" fill="${COLORS.text}"/>`,
    `<clipPath id="inside"><rect x="1" width="${layout.width - 2}" height="${barY + 1}"/></clipPath><g clip-path="url(#inside)">`,
    `<path class="wave" d="${wave(layout.width, barY - 18, 26, height)}" fill="#1f3a4a"/>`,
    `<path class="wave slow" d="${wave(layout.width, barY - 9, 20, height)}" fill="#2b5563"/></g>`,
    `<path d="M1 ${barY}H${layout.width - 1}V${height - 10}a9 9 0 0 1-9 9H10a9 9 0 0 1-9-9Z" fill="${COLORS.green}"/>`,
    layout === WIDE ? text(layout.margin, height - 10, 'onGreen', '[lviv] 0:profile*', 'font-size="13"') : '',
    text(layout.width - layout.margin, height - 10, 'onGreen', `language of the hour: ${message}`, `font-size="${layout === WIDE ? 13 : 12}" text-anchor="end"`),
  ].join(''), `.wave{animation:wave 9s linear infinite}.slow{animation-duration:14s;animation-direction:reverse}@keyframes wave{to{transform:translateX(-${layout.width / 2}px)}}@media (prefers-reduced-motion:reduce){.wave{animation:none}}`);
  // the bar has to change together with the language of the hour
  return { body, cacheSeconds: Math.min(CACHE_SECONDS, cacheSeconds) };
};

const PARTS = {
  intro,
  ...Object.fromEntries(Array.from({ length: SLOTS }, (_, i) => [`project${i + 1}`, project(i)])),
  stack,
  ...Object.fromEntries(Object.keys(LINKS).map((name, i, all) => [name, link(name, i, all)])),
  euler: eulerBanner,
  codewarsbadge: codewarsBanner,
  bar,
};

module.exports = async (req, res) => {
  const { part = 'intro', narrow, go } = req.query ?? {};
  if (go !== undefined) {
    const item = (await projects())?.[Number(/^project(\d)$/.exec(go)?.[1]) - 1];
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${CACHE_SECONDS}`);
    return res.redirect(302, item?.url ?? projects.ALL_URL);
  }
  if (!Object.hasOwn(PARTS, part)) return res.status(404).send('Unknown part');
  // a part is an SVG, or { body, cacheSeconds } when it needs its own cache time
  const drawn = await PARTS[part](narrow === undefined ? WIDE : NARROW);
  const { body, cacheSeconds } = typeof drawn === 'string' ? { body: drawn, cacheSeconds: CACHE_SECONDS } : drawn;
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${cacheSeconds}`);
  res.status(200).send(body);
};

// read by the tests
Object.assign(module.exports, { PARTS, LINKS, STACK, PHRASES, BADGE_COLORS });
