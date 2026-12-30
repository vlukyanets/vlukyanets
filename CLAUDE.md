## Project
GitHub profile README (`README.md`) plus a tiny Vercel backend for its terminal image,
deployed at https://vlukyanets.vercel.app.
- `api/terminal.js` draws the README terminal as SVG, reading the badge endpoints for
  live values. Links don't work inside an image, so it is cut into parts (`?part=`):
  README stacks them with no whitespace between tags, `align="top"` and `width="100%"`,
  each project slot in its own link. `&narrow` is the phone layout, picked by a
  `<source media="(max-width: 767px)">`. It is dark in both GitHub themes.
  Technologies are in `STACK`, the rotating `fortune` lines in `PHRASES`; a new badge
  color needs a readable shade in `BADGE_COLORS`. Repeat stack changes in the README `alt`.
  Profile links are tiles from `LINKS`, side by side at `width="14.285%"` (100% / 7), with
  icons embedded from `assets/`; the link itself is in README.
  `api/_banners.js` fetches the Project Euler and Codewars banners, cached for an hour.
  Projects are live: `api/_projects.js` takes own public repositories with a description,
  latest push first, for the five slots `project1` to `project5`; README links a slot
  to `?go=project1` etc., which redirects to the repository.
- The other `api/*.js` are Vercel functions returning shields.io endpoint JSON, usable as
  `https://img.shields.io/endpoint?url=https://vlukyanets.vercel.app/api/<name>`.
- `api/_badge.js` holds the shared response; its `cacheSeconds` goes both into the
  Vercel cache header and the JSON, which shields.io uses for the badge cache
  (never under 300 s). Badge URLs in README carry no `cacheSeconds`: shields.io
  takes the longer of the two, so a URL value would override the endpoint's.
  `api/_clock.js` gives Lviv local time to badges that follow the clock (uptime, mood),
  `api/_workday.js` the day's working hours they share; `api/_hash.js` turns an hour
  or a day into a pick that looks random but is the same for everyone (language of
  the hour, the workday).
  Files starting with `_` are not routes.
- New badge = new `api/<name>.js` using `_badge.js` with its URL in
  `.github/workflows/links.yml`, then an `<img>` in README; a test checks that
  the three agree.
- Merge a new endpoint before the README badge that uses it: right after a merge
  Vercel is still deploying, and shields.io caches the 404 as "resource not found"
  for 300 s.
- No `package.json`, no build step, plain CommonJS on Vercel's Node runtime.
- Tests: `node --test` runs `test/badges.test.js` (CI on PRs touching `api/`,
  `test/`, README or the workflows). Mock `Math.random` and `Date.now` so every
  branch runs each time. Keep tests out of `api/`: every file there becomes a route.
- CI pins the Node.js major in `test.yml`; keep it equal to the Vercel project setting.
  Workflows run on a pinned runner image (`ubuntu-24.04`); Dependabot does not bump it.
- `vercel.json`: root redirects to the GitHub profile; builds are skipped
  unless `api/`, `assets/` or `vercel.json` changed; `assets/` ships with `api/terminal.js`.
- Logos shown in the terminal live in `assets/`.

## README layout
- Icons sit in `<p align="center">` rows, not tables: tables shrink icons to
  ~16px on phones, paragraphs wrap. Each icon is `<a href title><img hspace="6"
  width="40" height="40" alt></a>`; GitHub keeps `hspace` but strips `vspace` and `style`.
- Icons must read on both GitHub themes. Black or near-black icons get a
  `<picture>` with `<source media="(prefers-color-scheme: dark)"
  srcset="https://cdn.simpleicons.org/<slug>/white">`.
- Profile icons are square. Sites without a usable square icon get one in
  `assets/` as an 80×80 PNG (shown at 40px), cut from the site's own artwork,
  on a rounded tile when the mark needs a background to stay visible.
- Check README changes on a phone width too: no row or table wider than ~340px.
- `.github/workflows/links.yml` checks README links and every language article and
  logo weekly; `.github/scripts/check-badges.js` checks what the deployed endpoints
  return, weekly and after each production deploy. Failures open or update one
  `broken-links` issue, a clean run closes it. Actions are pinned by SHA and bumped
  by Dependabot; workflows get read-only tokens unless a job needs more.

## Commits and branches
- Make changes in separate branch
- Branch names are short, lowercase, hyphenated and say what changes
  (`add-some-new-site`); no generated names or `claude/` prefixes.
- Subject: one line, imperative, plain language. Body: optional, one paragraph.
- No Conventional Commits prefixes, no AI attribution lines in commits or
  pull requests.
