// Repositories for the README terminal: public, own, not archived, with a description,
// latest push first. Files starting with "_" are not routes.
const USER = 'vlukyanets';
const KEEP_MS = 30 * 60 * 1000;

// Each part of the terminal asks for the list, and GitHub allows few requests without a token,
// so a warm function remembers it, also for when GitHub is down.
let last = null;

// [{ name, description, url }], or null when GitHub is down and nothing is remembered
module.exports = async () => {
  if (last && Date.now() - last.time < KEEP_MS) return last.projects;
  try {
    const response = await fetch(`https://api.github.com/users/${USER}/repos?sort=pushed&per_page=100`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'readme-terminal' },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`GitHub API responded ${response.status}`);
    const projects = (await response.json())
      .filter((repo) => repo.description && !repo.fork && !repo.archived && repo.name !== USER)
      .map(({ name, description }) => ({ name, description, url: `https://github.com/${USER}/${name}` }));
    last = { time: Date.now(), projects };
  } catch (err) {
    console.error(err);
  }
  return last?.projects ?? null;
};

module.exports.ALL_URL = `https://github.com/${USER}?tab=repositories`;
// for the tests
module.exports.forget = () => { last = null; };
