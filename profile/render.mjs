// Renders animated SVG cards (light + dark) into profile/cards/ and writes README.md.
// Pure Node ESM. Every detail a human edits lives in config.json.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const config = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
const dataPath = join(here, 'data', 'github.json');
const data = existsSync(dataPath)
  ? JSON.parse(readFileSync(dataPath, 'utf8'))
  : { sample: true, totals: { commits: 0, prs: 0, issues: 0, stars: 0, repos: 0, followers: 0 }, calendar: [], totalContributions: 0, languages: [], currentStreak: { count: 0 }, longestStreak: { count: 0, dates: [] } };
const D = config.animationSeconds || 12;
const cardsDir = join(here, 'cards');
rmSync(cardsDir, { recursive: true, force: true });
mkdirSync(cardsDir, { recursive: true });

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n));
const hash7 = (s) => createHash('md5').update(s).digest('hex').slice(0, 7);

// ---- font subset (JetBrains Mono, only the glyphs these cards use) ----
const CHARSET = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '·—–→•◆';
async function fontCSS() {
  try {
    const reg = readFileSync(join(here, 'fonts', 'JetBrainsMono-Regular.ttf'));
    const bold = readFileSync(join(here, 'fonts', 'JetBrainsMono-Bold.ttf'));
    const [r, b] = await Promise.all([
      subsetFont(reg, CHARSET, { targetFormat: 'woff2' }),
      subsetFont(bold, CHARSET, { targetFormat: 'woff2' }),
    ]);
    return `@font-face{font-family:'JetBrains Mono';font-weight:400;src:url(data:font/woff2;base64,${r.toString('base64')}) format('woff2')}
@font-face{font-family:'JetBrains Mono';font-weight:700;src:url(data:font/woff2;base64,${b.toString('base64')}) format('woff2')}`;
  } catch (e) {
    console.log('Font subset failed, falling back to system monospace:', e.message);
    return '';
  }
}
const FONTCSS = await fontCSS();

function styleBlock() {
  return `<style>${FONTCSS}
text{font-family:'JetBrains Mono',ui-monospace,monospace}
.sweep{display:none}
</style>`;
}

function svg(w, h, p, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">
<rect width="${w}" height="${h}" rx="24" fill="${p.card}"/>
<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="23" fill="none" stroke="${p.border}" stroke-width="3"/>
${styleBlock()}
${body}
</svg>`;
}

function cardTitle(x, y, p, label, rightW = null) {
  const sample = data.sample ? `<text x="${rightW - 36}" y="${y}" text-anchor="end" font-size="15" letter-spacing="3" fill="${p.accentDeep}">SAMPLE DATA</text>` : '';
  return `<text x="${x}" y="${y}" font-size="17" font-weight="700" letter-spacing="5" fill="${p.secondary}">${esc(label)}</text>${sample}`;
}
const sq = (x, y, s, fill, delay, extra = '') =>
  `<rect class="sq" x="${x}" y="${y}" width="${s}" height="${s}" rx="${Math.max(2, s * 0.22)}" fill="${fill}" style="animation-delay:${delay.toFixed(2)}s" ${extra}/>`;

function iconPath(key, x, y, size, fill) {
  if (key === 'custom-aws') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><text x="12" y="16" text-anchor="middle" font-size="9" font-weight="700" fill="${fill}">aws</text></svg>`;
  }
  if (key === 'custom-matplotlib' || key === 'custom-dataviz') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><rect x="4" y="13" width="4" height="7" fill="${fill}"/><rect x="10" y="9" width="4" height="11" fill="${fill}"/><rect x="16" y="5" width="4" height="15" fill="${fill}"/></svg>`;
  }
  if (key === 'custom-oop') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><text x="12" y="16" text-anchor="middle" font-size="8.5" font-weight="700" fill="${fill}">OOP</text></svg>`;
  }
  if (key === 'custom-ml') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="M6 6 L12 12 L18 6 M6 6 L6 18 M18 6 L18 18 M6 18 L12 12 L18 18" stroke="${fill}" stroke-width="1.6" fill="none"/><circle cx="6" cy="6" r="2.6" fill="${fill}"/><circle cx="18" cy="6" r="2.6" fill="${fill}"/><circle cx="12" cy="12" r="3" fill="${fill}"/><circle cx="6" cy="18" r="2.6" fill="${fill}"/><circle cx="18" cy="18" r="2.6" fill="${fill}"/></svg>`;
  }
  if (key === 'custom-data-analysis') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><rect x="3" y="13" width="3.4" height="7" fill="${fill}"/><rect x="8.4" y="10" width="3.4" height="10" fill="${fill}"/><rect x="13.8" y="7" width="3.4" height="13" fill="${fill}"/><circle cx="17.5" cy="16.5" r="4" fill="none" stroke="${fill}" stroke-width="2"/><line x1="20.3" y1="19.3" x2="22.5" y2="21.5" stroke="${fill}" stroke-width="2.2"/></svg>`;
  }
  if (key === 'custom-problem-solving') {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><circle cx="12" cy="10" r="5.2" fill="${fill}"/><rect x="9.6" y="16" width="4.8" height="2" rx="0.8" fill="${fill}"/><rect x="10.6" y="19" width="2.8" height="2" rx="0.8" fill="${fill}"/><path d="M12 1.8 V4 M4.5 4.5 L6.2 6.2 M19.5 4.5 L17.8 6.2" stroke="${fill}" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  }
  const ic = simpleIcons[key];
  if (!ic) {
    // No LinkedIn glyph in simple-icons (brand removed) — draw the classic "in" mark.
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="${fill}"/><text x="12" y="17.5" text-anchor="middle" font-size="13" font-weight="700" fill="#FFFBF2">in</text></svg>`;
  }
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${ic.path}" fill="${fill}"/></svg>`;
}
const ICON_KEYS = {
  'Python': 'siPython', 'TensorFlow': 'siTensorflow', 'PyTorch': 'siPytorch', 'scikit-learn': 'siScikitlearn',
  'Pandas': 'siPandas', 'NumPy': 'siNumpy', 'React': 'siReact', 'Next.js': 'siNextdotjs', 'TypeScript': 'siTypescript',
  'Node.js': 'siNodedotjs', 'Tailwind CSS': 'siTailwindcss', 'Flutter': 'siFlutter', 'Dart': 'siDart',
  'PostgreSQL': 'siPostgresql', 'Git': 'siGit', 'Docker': 'siDocker',
  'SQL': 'siMysql', 'Jupyter Notebook': 'siJupyter', 'Matplotlib': 'custom-matplotlib',
  'AWS': 'custom-aws', 'Java': 'siOpenjdk', 'C++': 'siCplusplus',
  'Object-Oriented Programming (OOP)': 'custom-oop', 'Data Analysis': 'custom-data-analysis',
  'Machine Learning': 'custom-ml', 'Data Visualization': 'custom-dataviz',
  'Amazon Web Services (AWS)': 'custom-aws', 'Problem Solving': 'custom-problem-solving',
  'GitHub': 'siGithub', 'LinkedIn': 'siLinkedin', 'Instagram': 'siInstagram', 'Email': 'siGmail',
};

// ---- avatar pixel grid (56x56 luminance -> shade index 0 bright .. 6 dark) ----
const AVATAR_N = 56;
async function avatarGrid() {
  const src = join(here, 'avatar.jpg');
  const meta = await sharp(src).metadata();
  // Tight crop around the face (centre ~48% x, ~25% y of the source photo, hair to chin).
  const side = Math.round(Math.min(meta.width, meta.height) * 0.30);
  const left = Math.round(meta.width * 0.48 - side / 2);
  const top = Math.round(meta.height * 0.25 - side / 2);
  const { data: px, info } = await sharp(src)
    .extract({ left: Math.max(0, left), top: Math.max(0, top), width: side, height: side })
    .resize(560, 560, { kernel: 'lanczos3' }).sharpen({ sigma: 1.2 })
    .resize(AVATAR_N, AVATAR_N, { kernel: 'lanczos3' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  // Contrast-stretch to this crop's 5th-95th percentile, gamma-lift shadows, bucket into 7 shades.
  // Direct sepia mapping in both themes (bright bg = pale, hair = deep) so the face reads instantly.
  const lums = Array.from({ length: AVATAR_N * AVATAR_N }, (_, i) => px[i * info.channels]);
  const sorted = [...lums].sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.05)], hi = sorted[Math.floor(sorted.length * 0.95)];
  const range = Math.max(1, hi - lo);
  return lums.map((lum) => {
    const t = Math.sqrt(Math.min(1, Math.max(0, (lum - lo) / range)));
    return Math.round((1 - t) * 6);
  });
}
const AVATAR = await avatarGrid().catch(() => new Array(AVATAR_N * AVATAR_N).fill(0));
const AVATAR_SHADES = {
  light: ['#F6E3A1', '#E3C26A', '#BF9B3F', '#96742A', '#6E551F', '#4A3A16', '#241A0C'],
  dark: ['#F6E3A1', '#E3C26A', '#BF9B3F', '#96742A', '#6E551F', '#4A3A16', '#241A0C'],
};

// ---- 5x7 pixel font ----
const FONT5x7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '01010', '00100', '00100', '00100', '01010', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// ---- Card 1: header ----
function headerCard(theme) {
  const p = config.colors[theme];
  const shades = AVATAR_SHADES[theme];
  let face = '';
  for (let y = 0; y < AVATAR_N; y++) for (let x = 0; x < AVATAR_N; x++) {
    const idx = AVATAR[y * AVATAR_N + x];
    face += `<rect x="${(40 + x * 7).toFixed(1)}" y="${(14 + y * 7).toFixed(1)}" width="5.8" height="5.8" rx="1.4" fill="${shades[idx]}"/>`;
  }
  const name = config.shortName.toUpperCase();
  const pitch = 21, size = 17, x0 = 548, y0 = 64;
  let pixels = '', clip = '';
  [...name].forEach((ch, li) => {
    const glyph = FONT5x7[ch] || FONT5x7[' '];
    glyph.forEach((row, ry) => [...row].forEach((bit, rx) => {
      if (bit !== '1') return;
      const gx = li * 6 + rx;
      const X = x0 + gx * pitch, Y = y0 + ry * pitch;
      pixels += sq(X, Y, size, p.squares[4], gx * 0.05);
      clip += `<rect x="${X}" y="${Y}" width="${size}" height="${size}" rx="3"/>`;
    }));
  });
  const nameW = name.length * 6 * pitch;
  const body = `${face}
<defs><clipPath id="nameClip">${clip}</clipPath>
<linearGradient id="sweepG" x1="0" x2="1"><stop offset="0" stop-color="${p.accent}" stop-opacity="0"/><stop offset=".5" stop-color="#FFF7DD" stop-opacity=".85"/><stop offset="1" stop-color="${p.accent}" stop-opacity="0"/></linearGradient></defs>
<g clip-path="url(#nameClip)"><rect class="sweep" x="${x0}" y="${y0 - 8}" width="120" height="170" fill="url(#sweepG)" style="animation-delay:2.4s"/></g>
${pixels}
<text class="fade" x="${x0}" y="282" font-size="30" font-weight="700" letter-spacing="4" fill="${p.text}">${esc(config.name.toUpperCase())}</text>
<text class="fade" x="${x0}" y="322" font-size="20" letter-spacing="2" fill="${p.accentDeep}">${esc(config.role)}</text>
<text class="fade" x="${x0}" y="356" font-size="18" letter-spacing="3" fill="${p.secondary}">${esc(config.location)}</text>`;
  return svg(1280, 420, p, body, `${config.name} header`);
}

// ---- Card 2: about (git log) ----
function aboutCard(theme) {
  const p = config.colors[theme];
  const rows = config.about.slice(0, 5);
  const top = 108, rowH = 52, bx = 100;
  let body = `<text x="48" y="58" font-size="18" fill="${p.secondary}">~/sujal — zsh</text>
<circle cx="1180" cy="48" r="9" fill="${p.squares[3]}"/><circle cx="1212" cy="48" r="9" fill="${p.squares[1]}"/>`;
  body += `<path d="M ${bx} ${top + 6} V ${top + (rows.length - 1) * rowH + 6}" stroke="${p.border}" stroke-width="3" fill="none" class="fade"/>`;
  rows.forEach((a, i) => {
    const y = top + i * rowH;
    const delay = 0.3 + i * 0.45;
    body += `<g class="sq" style="animation-delay:${delay}s">
<circle cx="${bx}" cy="${y}" r="10" fill="${p.card}" stroke="${p.accent}" stroke-width="4"/>
<text x="132" y="${y + 7}" font-size="21" font-weight="700" fill="${p.accentDeep}">${hash7(a.message)}</text>
<text x="228" y="${y + 7}" font-size="21" fill="${p.text}">${esc(a.message)}</text>`;
    if (i === 0) { const pillX = 228 + a.message.length * 12.7 + 18; body += `<rect x="${pillX}" y="${y - 22}" width="196" height="30" rx="15" fill="${p.accent}"/><text x="${pillX + 98}" y="${y}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme === 'dark' ? '#171208' : '#FFFBF2'}">HEAD -&gt; main</text>`; }
    body += `<text x="1204" y="${y + 7}" text-anchor="end" font-size="19" fill="${p.secondary}">${esc(a.date)}</text></g>`;
  });
  const h = top + rows.length * rowH + 28;
  return svg(1280, h, p, body, 'About');
}

// ---- Card 3: stack tiles ----
function stackCard(theme) {
  const p = config.colors[theme];
  const items = config.stack.slice(0, 24);
  const cols = items.length <= 8 ? Math.max(1, items.length) : items.length <= 18 ? 6 : 8;
  const gapX = 12, gapY = 14, x0 = 38, y0 = 86;
  const tileW = Math.floor((1280 - x0 * 2 - (cols - 1) * gapX) / cols), tileH = 112;
  const tileLabel = (name, cx, cy) => {
    const TX = cx + tileW / 2;
    if (name.length <= 16) return `<text x="${TX}" y="${cy + 90}" text-anchor="middle" font-size="16" fill="${p.text}">${esc(name)}</text>`;
    if (name.length <= 21) return `<text x="${TX}" y="${cy + 90}" text-anchor="middle" font-size="13" fill="${p.text}">${esc(name)}</text>`;
    const lines = [];
    let cur = '';
    for (const w of name.split(' ')) {
      if ((cur + ' ' + w).trim().length > 19 && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 2).map((l, li) => `<text x="${TX}" y="${cy + 76 + li * 20}" text-anchor="middle" font-size="15" fill="${p.text}">${esc(l)}</text>`).join('');
  };
  let body = cardTitle(48, 52, p, 'STACK', 1280);
  items.forEach((name, i) => {
    const cx = x0 + (i % cols) * (tileW + gapX), cy = y0 + Math.floor(i / cols) * (tileH + gapY);
    body += `<g class="sq" style="animation-delay:${(i * 0.09).toFixed(2)}s">
<rect x="${cx}" y="${cy}" width="${tileW}" height="${tileH}" rx="14" fill="${theme === 'dark' ? '#211809' : '#FFF6E0'}" stroke="${p.border}" stroke-width="2"/>
${iconPath(ICON_KEYS[name], cx + tileW / 2 - 19, cy + 13, 38, theme === 'dark' ? p.accent : p.accentDeep)}
${tileLabel(name, cx, cy)}</g>`;
  });
  const rows = Math.ceil(items.length / cols) || 1;
  return svg(1280, y0 + rows * tileH + (rows - 1) * gapY + 30, p, body, 'Stack');
}

// ---- shared data helpers ----
const LANG_COLORS = { Python: '#3572A5', TypeScript: '#3178C6', JavaScript: '#C9A227', Dart: '#00B4AB', Java: '#B07219', 'C++': '#C75B7A', C: '#8A8A8A', HTML: '#D1613B', CSS: '#6C5B9E', 'Jupyter Notebook': '#D97B36', Kotlin: '#8E6CC8', Go: '#3AA6B9', Rust: '#C98A5E', Vue: '#3FB27F' };
const LANG_FALLBACK = ['#C9A227', '#8C6A1F', '#DFC26E', '#A57F1F', '#E3C26A', '#5C4718'];
const langColor = (name, i) => LANG_COLORS[name] || LANG_FALLBACK[i % LANG_FALLBACK.length];
function shadeFor(count, p) {
  if (count <= 0) return p.squares[0];
  if (count <= 2) return p.squares[1];
  if (count <= 5) return p.squares[2];
  if (count <= 9) return p.squares[3];
  return p.squares[4];
}

// ---- Card 4: stats towers ----
function statsCard(theme) {
  const p = config.colors[theme];
  const t = data.totals;
  const stats = [
    ['COMMITS', t.commits], ['PULL REQUESTS', t.prs], ['ISSUES', t.issues], ['STARS', t.stars], ['REPOS', t.repos],
  ];
  const max = Math.max(1, ...stats.map((s) => s[1]));
  const baseline = 396, blockH = 27, blockGap = 5, maxBlocks = 7;
  let body = cardTitle(40, 52, p, 'STATISTICS', 630);
  stats.forEach(([label, val], i) => {
    const cx = 82 + i * 116;
    const blocks = Math.max(1, Math.round(1 + (Math.log10(val + 1) / Math.log10(max + 1)) * (maxBlocks - 1)));
    for (let b = 0; b < blocks; b++) {
      body += `<rect class="sq" x="${cx - 26}" y="${baseline - (b + 1) * (blockH + blockGap)}" width="52" height="${blockH}" rx="6" fill="${p.squares[Math.min(4, 1 + b)]}" style="animation-delay:${(i * 0.18 + b * 0.12).toFixed(2)}s"/>`;
    }
    body += `<text x="${cx}" y="${baseline - blocks * (blockH + blockGap) - 14}" text-anchor="middle" font-size="26" font-weight="700" fill="${p.text}">${fmt(val)}</text>
<text x="${cx}" y="${baseline + 32}" text-anchor="middle" font-size="15" letter-spacing="1" fill="${p.secondary}">${esc(label)}</text>`;
  });
  body += `<line x1="36" y1="${baseline}" x2="594" y2="${baseline}" stroke="${p.border}" stroke-width="3"/>`;
  return svg(630, 474, p, body, 'GitHub statistics');
}

// ---- Card 5: languages ----
function languagesCard(theme) {
  const p = config.colors[theme];
  const langs = (data.languages.length ? data.languages : [{ name: 'Python', percent: 100 }]).slice(0, 6);
  let cells = [];
  langs.forEach((l, i) => { for (let k = 0; k < l.percent; k++) cells.push(langColor(l.name, i)); });
  while (cells.length < 100) cells.push(p.squares[0]);
  cells = cells.slice(0, 100);
  let body = cardTitle(40, 52, p, 'LANGUAGES', 630);
  cells.forEach((c, idx) => {
    const x = 40 + (idx % 10) * 36, y = 86 + Math.floor(idx / 10) * 36;
    body += sq(x, y, 30, c, idx * 0.018);
  });
  langs.forEach((l, i) => {
    const y = 104 + i * 56;
    body += `<g class="fade" style="animation-delay:${(i * 0.25).toFixed(2)}s"><rect x="424" y="${y - 16}" width="20" height="20" rx="5" fill="${langColor(l.name, i)}"/><text x="458" y="${y}" font-size="19" fill="${p.text}">${esc(l.name)}</text><text x="458" y="${y + 24}" font-size="16" font-weight="700" fill="${p.accentDeep}">${l.percent}%</text></g>`;
  });
  return svg(630, 474, p, body, 'Top languages');
}

// ---- Card 6: streak year graph ----
function streakCard(theme) {
  const p = config.colors[theme];
  const days = [...data.calendar].sort((a, b) => a.date.localeCompare(b.date)).slice(-364);
  const longest = new Set(data.longestStreak.dates || []);
  const pitch = 20, x0 = 44, y0 = 92;
  let body = cardTitle(48, 52, p, 'CONTRIBUTION STREAK', 1280);
  // month labels (approx: label first day of each month)
  days.forEach((d, idx) => {
    const col = Math.floor(idx / 7), row = idx % 7;
    const isLong = longest.has(d.date);
    const label = d.date.slice(8) === '01' ? `<text x="${x0 + col * pitch}" y="${y0 - 12}" font-size="15" fill="${p.secondary}">${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][Number(d.date.slice(5, 7)) - 1]}</text>` : '';
    body += label + sq(x0 + col * pitch, y0 + row * pitch, 16, shadeFor(d.count, p), col * 0.02 + row * 0.02, isLong ? `stroke="${p.accent}" stroke-width="2.5"` : '');
  });
  const yStats = y0 + 7 * pitch + 54;
  const cur = data.currentStreak, lon = data.longestStreak;
  const cells = [
    ['TOTAL CONTRIBUTIONS', fmt(data.totalContributions), 'last year'],
    ['CURRENT STREAK', `${cur.count} days`, cur.start && cur.end ? `${cur.start} → ${cur.end}` : ''],
    ['LONGEST STREAK', `${lon.count} days`, lon.start && lon.end ? `${lon.start} → ${lon.end}` : ''],
  ];
  cells.forEach(([label, val, sub], i) => {
    const x = 64 + i * 410;
    body += `<g class="fade" style="animation-delay:${(0.6 + i * 0.3).toFixed(2)}s"><text x="${x}" y="${yStats}" font-size="16" letter-spacing="3" fill="${p.secondary}">${label}</text><text x="${x}" y="${yStats + 40}" font-size="34" font-weight="700" fill="${p.text}">${esc(val)}</text><text x="${x}" y="${yStats + 68}" font-size="16" fill="${p.accentDeep}">${esc(sub)}</text></g>`;
  });
  return svg(1280, yStats + 96, p, body, 'Contribution streak');
}

// ---- Card 7: project cards (only rendered when config.projects is non-empty) ----
function projectCard(theme, pr) {
  const p = config.colors[theme];
  const body = `<text x="40" y="66" font-size="26" font-weight="700" fill="${p.text}">${esc(pr.name)}</text>
<text x="40" y="108" font-size="19" fill="${p.secondary}">${esc(pr.description)}</text>
<circle cx="52" cy="158" r="9" fill="${p.accent}"/><text x="72" y="${166}" font-size="18" fill="${p.text}">${esc(pr.language || '')}</text>
${(pr.tags || []).map((t, i) => `<rect x="${40 + i * 132}" y="186" width="118" height="30" rx="15" fill="${p.squares[1]}"/><text x="${99 + i * 132}" y="207" text-anchor="middle" font-size="15" fill="${theme === 'dark' ? p.text : p.accentDeep}">${esc(t)}</text>`).join('')}`;
  return svg(630, 244, p, body, pr.name);
}
function projectsHeading(theme) {
  const p = config.colors[theme];
  return svg(1280, 104, p, `<text x="48" y="66" font-size="24" font-weight="700" letter-spacing="5" fill="${p.text}">SELECTED WORK</text>`, 'Selected work');
}

// ---- Card 8: link buttons ----
function linkCard(theme, link) {
  const p = config.colors[theme];
  const body = `${iconPath(ICON_KEYS[link.icon] || link.icon, 34, 52, 48, theme === 'dark' ? p.accent : p.accentDeep)}
<text x="102" y="76" font-size="24" font-weight="700" fill="${p.text}">${esc(link.label)}</text>
<text x="102" y="108" font-size="16" fill="${p.secondary}">${esc(link.sub)}</text>`;
  return svg(420, 152, p, body, link.label);
}

// ---- Card 9: footer ----
function footerCard(theme) {
  const p = config.colors[theme];
  let bars = '';
  for (let i = 0; i < 24; i++) bars += sq(48 + i * 33, 78, 26, p.squares[2 + (i > 18 ? 2 : i > 10 ? 1 : 0)], i * 0.11);
  const body = `<text x="48" y="52" font-size="24" fill="${p.text}"><tspan fill="${p.accentDeep}" font-weight="700">$</tspan> git push origin main</text>
${bars}
<text class="fade" x="48" y="148" font-size="21" fill="${p.accentDeep}" style="animation-delay:3s">Everything up-to-date</text>`;
  return svg(1280, 178, p, body, 'Footer');
}

// ---- build all cards ----
const written = {};
function emit(name, lightSvg, darkSvg) {
  writeFileSync(join(cardsDir, `${name}-light.svg`), lightSvg);
  writeFileSync(join(cardsDir, `${name}-dark.svg`), darkSvg);
  written[name] = true;
}
emit('header', headerCard('light'), headerCard('dark'));
emit('about', aboutCard('light'), aboutCard('dark'));
emit('stack', stackCard('light'), stackCard('dark'));
emit('stats', statsCard('light'), statsCard('dark'));
emit('languages', languagesCard('light'), languagesCard('dark'));
emit('streak', streakCard('light'), streakCard('dark'));
emit('footer', footerCard('light'), footerCard('dark'));
for (const link of config.links) {
  emit(`link-${link.label.toLowerCase()}`, linkCard('light', link), linkCard('dark', link));
}
const hasProjects = Array.isArray(config.projects) && config.projects.length > 0;
if (hasProjects) {
  emit('projects-heading', projectsHeading('light'), projectsHeading('dark'));
  config.projects.slice(0, 4).forEach((pr, i) => emit(`project-${i + 1}`, projectCard('light', pr), projectCard('dark', pr)));
}

// ---- README ----
// Cache-bust: GitHub's image proxy caches by URL, so version each render by fetch time.
const cacheBust = data.generatedAt ? Math.floor(Date.parse(data.generatedAt) / 1000) : 1;
const pic = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg?v=${cacheBust}"><img src="profile/cards/${name}-light.svg?v=${cacheBust}" alt="${esc(alt)}"${width ? ` width="${width}"` : ''}></picture>`;
const lines = [];
lines.push('<!-- Profile cards are generated by profile/render.mjs — edit profile/config.json, then run: npm run build -->');
lines.push(`<div align="center">${pic('header', `${config.name} — ${config.role}`, '100%')}</div>`, '');
lines.push(`<div align="center">${pic('about', 'About — recent git log', '100%')}</div>`, '');
lines.push(`<div align="center">${pic('stack', 'Tech stack', '100%')}</div>`, '');
lines.push(`<div align="center">${pic('stats', 'GitHub statistics', '49%')} ${pic('languages', 'Top languages', '49%')}</div>`, '');
lines.push(`<div align="center">${pic('streak', 'Contribution streak', '100%')}</div>`, '');
if (hasProjects) {
  lines.push(`<div align="center">${pic('projects-heading', 'Selected work', '100%')}</div>`, '');
  for (let i = 0; i < Math.min(4, config.projects.length); i += 2) {
    const a = config.projects[i], b = config.projects[i + 1];
    const wrap = (pr, idx) => pr.url ? `<a href="${esc(pr.url)}">${pic(`project-${idx}`, pr.name, '49%')}</a>` : pic(`project-${idx}`, pr.name, '49%');
    const pair = b ? `${wrap(a, i + 1)} ${wrap(b, i + 2)}` : wrap(a, i + 1);
    lines.push(`<div align="center">${pair}</div>`, '');
  }
}
const linkPics = config.links.map((l) => `<a href="${esc(l.url)}">${pic(`link-${l.label.toLowerCase()}`, l.label, Math.floor(92 / config.links.length) + '%')}</a>`).join(' ');
lines.push(`<div align="center">${linkPics}</div>`, '');
lines.push(`<div align="center">${pic('footer', 'git push origin main — everything up to date', '100%')}</div>`);
writeFileSync(join(root, 'README.md'), lines.join('\n') + '\n');

// ---- local preview page (light + dark at GitHub README width) ----
const cardImg = (name, w) => `<img src="cards/${name}-light.svg" style="width:${w}"><img src="cards/${name}-dark.svg" style="width:${w}">`;
const previewParts = [cardImg('header', '100%'), cardImg('about', '100%'), cardImg('stack', '100%'),
  `<div>${cardImg('stats', '49%')}${cardImg('languages', '49%')}</div>`, cardImg('streak', '100%')];
if (hasProjects) { previewParts.push(cardImg('projects-heading', '100%')); config.projects.slice(0, 4).forEach((_, i) => previewParts.push(cardImg(`project-${i + 1}`, '49%'))); }
for (const l of config.links) previewParts.push(`<a href="${esc(l.url)}">${cardImg(`link-${l.label.toLowerCase()}`, '24%')}</a>`);
previewParts.push(cardImg('footer', '100%'));
const preview = `<!doctype html><meta charset="utf-8"><title>Profile cards preview</title>
<body style="font-family:monospace;background:#888;margin:0;padding:24px">
<h2>Light</h2><div style="max-width:900px;margin:auto;background:#fff;padding:24px;border-radius:12px">
${['header', 'about', 'stack'].map((n) => `<img src="cards/${n}-light.svg" style="width:100%">`).join('')}
<img src="cards/stats-light.svg" style="width:49%"><img src="cards/languages-light.svg" style="width:49%">
<img src="cards/streak-light.svg" style="width:100%">
${config.links.map((l) => `<a href="${esc(l.url)}"><img src="cards/link-${l.label.toLowerCase()}-light.svg" style="width:24%"></a>`).join('')}
<img src="cards/footer-light.svg" style="width:100%"></div>
<h2>Dark</h2><div style="max-width:900px;margin:auto;background:#0d1117;padding:24px;border-radius:12px">
${['header', 'about', 'stack'].map((n) => `<img src="cards/${n}-dark.svg" style="width:100%">`).join('')}
<img src="cards/stats-dark.svg" style="width:49%"><img src="cards/languages-dark.svg" style="width:49%">
<img src="cards/streak-dark.svg" style="width:100%">
${config.links.map((l) => `<a href="${esc(l.url)}"><img src="cards/link-${l.label.toLowerCase()}-dark.svg" style="width:24%"></a>`).join('')}
<img src="cards/footer-dark.svg" style="width:100%"></div></body>`;
writeFileSync(join(here, 'preview.html'), preview);
console.log(`Rendered ${Object.keys(written).length} cards ×2 themes (sample=${data.sample}) + README.md + profile/preview.html`);
