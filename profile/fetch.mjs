// Fetches public GitHub data for username in config.json.
// With GITHUB_TOKEN: uses the GraphQL API (contribution calendar, commits, PRs, issues...).
// Without a token: tries the public REST API for totals/languages and uses clearly-labelled
// sample calendar data, so local previews still render. Never invents numbers on the token path.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
const LOGIN = config.username;
const token = process.env.GITHUB_TOKEN || '';
const outDir = join(here, 'data');
mkdirSync(outDir, { recursive: true });

const UA = { 'User-Agent': 'profile-cards', ...(token ? { Authorization: `Bearer ${token}` } : {}) };

function computeStreaks(days) {
  let current = [], longest = [], run = [];
  for (const d of days) {
    if (d.count > 0) { run.push(d); if (run.length > longest.length) longest = [...run]; }
    else run = [];
  }
  // current streak: walk back from today (or yesterday if today has 0 so far)
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let i = sorted.length - 1;
  if (i >= 0 && sorted[i].count === 0) i--;
  current = [];
  while (i >= 0 && sorted[i].count > 0) { current.unshift(sorted[i]); i--; }
  const fmt = (arr) => arr.length
    ? { count: arr.length, start: arr[0].date, end: arr[arr.length - 1].date, dates: arr.map((d) => d.date) }
    : { count: 0, start: null, end: null, dates: [] };
  return { currentStreak: fmt(current), longestStreak: fmt(longest) };
}

// Deterministic pseudo-random sample calendar (only used when there is no token).
function sampleCalendar() {
  let seed = 1919;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const days = [];
  const today = new Date();
  for (let i = 364; i >= 0; i--) {
    const d = new Date(today); d.setDate(today.getDate() - i);
    const weekend = [0, 6].includes(d.getDay());
    const count = Math.floor(rnd() * (weekend ? 4 : 11));
    days.push({ date: d.toISOString().slice(0, 10), count });
  }
  return days;
}

async function fetchGraphQL() {
  const query = `
    query($login: String!) {
      user(login: $login) {
        followers { totalCount }
        starredRepositories { totalCount }
        contributionsCollection {
          totalCommitContributions
          totalPRContributions
          totalIssueContributions
          contributionCalendar {
            weeks { contributionDays { date contributionCount } }
          }
        }
        repositories(first: 100, ownerAffinities: OWNER) {
          totalCount
          nodes {
            stargazerCount
            languages(first: 3, orderBy: { field: SIZE, direction: DESC }) {
              edges { size node { name } }
            }
          }
        }
      }
    }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  if (!res.ok) throw new Error(`GraphQL ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  const u = json.data.user;
  const calendar = u.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => ({ date: d.date, count: d.contributionCount }));
  const langBytes = {};
  let stars = 0;
  for (const r of u.repositories.nodes) {
    stars += r.stargazerCount || 0;
    for (const e of r.languages.edges) langBytes[e.node.name] = (langBytes[e.node.name] || 0) + e.size;
  }
  const totalLang = Object.values(langBytes).reduce((a, b) => a + b, 0) || 1;
  const languages = Object.entries(langBytes)
    .map(([name, bytes]) => ({ name, percent: Math.round((bytes / totalLang) * 100) }))
    .sort((a, b) => b.percent - a.percent).slice(0, 6);
  const sumPct = languages.reduce((a, l) => a + l.percent, 0);
  if (languages.length) languages[0].percent += 100 - sumPct;
  return {
    sample: false,
    totals: {
      commits: u.contributionsCollection.totalCommitContributions,
      prs: u.contributionsCollection.totalPRContributions,
      issues: u.contributionsCollection.totalIssueContributions,
      stars: stars + u.starredRepositories.totalCount,
      repos: u.repositories.totalCount,
      followers: u.followers.totalCount,
    },
    calendar,
    totalContributions: calendar.reduce((a, d) => a + d.count, 0),
    languages,
  };
}

// Real public data without any token: scrape the public contribution graph
// (date + count from each day cell's tooltip) and use REST/search for totals.
// Needed because the built-in GITHUB_TOKEN cannot run the GraphQL user query.
async function fetchPublicData() {
  const page = await fetch(`https://github.com/users/${LOGIN}/contributions`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (profile-cards)' },
  });
  if (!page.ok) throw new Error(`contributions page ${page.status}`);
  const html = await page.text();
  const tips = {};
  for (const m of html.matchAll(/<tool-tip[^>]*?for="([^"]+)"[^>]*>([^<>]+)<\/tool-tip>/g)) {
    const t = m[2].trim();
    tips[m[1]] = t.startsWith('No ') ? 0 : parseInt(t.replace(/,/g, ''), 10) || 0;
  }
  const calendar = [];
  for (const m of html.matchAll(/<td[^>]*?data-date="(\d{4}-\d{2}-\d{2})"[^>]*?id="([^"]+)"[^>]*?data-level="(\d)"/g)) {
    calendar.push({ date: m[1], count: tips[m[2]] ?? 0 });
  }
  calendar.sort((a, b) => a.date.localeCompare(b.date));
  if (calendar.length < 300) throw new Error(`only ${calendar.length} contribution days parsed`);

  const getJson = async (url) => {
    const r = await fetch(url, { headers: UA });
    if (!r.ok) throw new Error(`${url} -> ${r.status}`);
    return r.json();
  };
  const [user, repos, commitsSearch, prSearch, issueSearch] = await Promise.all([
    getJson(`https://api.github.com/users/${LOGIN}`),
    getJson(`https://api.github.com/users/${LOGIN}/repos?per_page=100`),
    getJson(`https://api.github.com/search/commits?q=author:${LOGIN}`).catch(() => ({ total_count: 0 })),
    getJson(`https://api.github.com/search/issues?q=author:${LOGIN}+type:pr`).catch(() => ({ total_count: 0 })),
    getJson(`https://api.github.com/search/issues?q=author:${LOGIN}+type:issue`).catch(() => ({ total_count: 0 })),
  ]);
  const langBytes = {};
  if (Array.isArray(repos)) {
    for (const repo of repos) {
      try {
        const langs = await getJson(repo.languages_url);
        for (const [name, bytes] of Object.entries(langs)) langBytes[name] = (langBytes[name] || 0) + bytes;
      } catch { /* ignore per-repo failures */ }
    }
  }
  const totalLang = Object.values(langBytes).reduce((a, b) => a + b, 0);
  const languages = Object.entries(langBytes)
    .map(([name, bytes]) => ({ name, percent: Math.round((bytes / totalLang) * 100) }))
    .sort((a, b) => b.percent - a.percent).slice(0, 6);
  if (languages.length) languages[0].percent += 100 - languages.reduce((a, l) => a + l.percent, 0);

  return {
    sample: false,
    totals: {
      commits: commitsSearch.total_count ?? 0,
      prs: prSearch.total_count ?? 0,
      issues: issueSearch.total_count ?? 0,
      stars: Array.isArray(repos) ? repos.reduce((a, r) => a + (r.stargazers_count || 0), 0) : 0,
      repos: user.public_repos ?? (Array.isArray(repos) ? repos.length : 0),
      followers: user.followers ?? 0,
    },
    calendar,
    totalContributions: calendar.reduce((a, d) => a + d.count, 0),
    languages,
  };
}

async function fetchRestFallback() {
  console.log('Using labelled sample calendar (public fetch unavailable).');
  const headers = { 'User-Agent': 'profile-cards' };
  let totals = { commits: 0, prs: 0, issues: 0, stars: 0, repos: 0, followers: 0 };
  let languages = [];
  try {
    const user = await (await fetch(`https://api.github.com/users/${LOGIN}`, { headers })).json();
    const repos = await (await fetch(`https://api.github.com/users/${LOGIN}/repos?per_page=100`, { headers })).json();
    if (Array.isArray(repos)) {
      totals.repos = user.public_repos ?? repos.length;
      totals.followers = user.followers ?? 0;
      totals.stars = repos.reduce((a, r) => a + (r.stargazers_count || 0), 0);
      const byLang = {};
      for (const r of repos) if (r.language) byLang[r.language] = (byLang[r.language] || 0) + 1;
      const entries = Object.entries(byLang).sort((a, b) => b[1] - a[1]);
      const total = entries.reduce((a, e) => a + e[1], 0) || 1;
      languages = entries.slice(0, 6).map(([name, n]) => ({ name, percent: Math.round((n / total) * 100) }));
      if (languages.length) languages[0].percent += 100 - languages.reduce((a, l) => a + l.percent, 0);
    }
  } catch (e) {
    console.log(`REST fallback unavailable (${e.message}) — sample totals will be used.`);
  }
  const calendar = sampleCalendar();
  const total = calendar.reduce((a, d) => a + d.count, 0);
  if (!totals.commits) totals.commits = Math.round(total * 0.62);
  if (!totals.prs) totals.prs = Math.round(total * 0.08);
  if (!totals.issues) totals.issues = Math.round(total * 0.05);
  return {
    sample: true,
    totals,
    calendar,
    totalContributions: total,
    languages: languages.length ? languages : [{ name: 'Python', percent: 42 }, { name: 'TypeScript', percent: 31 }, { name: 'Dart', percent: 27 }],
  };
}

let data;
try {
  data = token ? await fetchGraphQL() : await fetchPublicData();
} catch (e) {
  console.log(`Primary fetch failed (${e.message}) — trying public data, then sample.`);
  try {
    data = await fetchPublicData();
  } catch (e2) {
    console.log(`Public fetch failed (${e2.message}) — falling back to sample data.`);
    data = await fetchRestFallback();
  }
}
data = { generatedAt: new Date().toISOString(), ...data, ...computeStreaks(data.calendar) };
writeFileSync(join(outDir, 'github.json'), JSON.stringify(data, null, 2));
console.log(`Wrote profile/data/github.json (sample=${data.sample}, days=${data.calendar.length}, total=${data.totalContributions})`);
