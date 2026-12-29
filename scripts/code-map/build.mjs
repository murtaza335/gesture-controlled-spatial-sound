// Builds CODE_MAP.html: screenshots of the app where every component opens its code in VS Code.
//
//   node scripts/code-map/build.mjs            find the line numbers again (quick, after editing code)
//   node scripts/code-map/build.mjs --shoot    take the screenshots again too (needs Chrome, a dev server on
//                                              localhost:5173, or MAP_URL, and: npm i --no-save playwright-core)
import { readFileSync, writeFileSync, existsSync, globSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { SCREENS, COLOURS } from './components.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const GEO = resolve(HERE, 'shots/geometry.json');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');

const cache = new Map();
const linesOf = (file) => {
  if (!cache.has(file)) cache.set(file, readFileSync(resolve(ROOT, file), 'utf8').split('\n'));
  return cache.get(file);
};
const problems = [];

/** 'file|text' → { file, line, code } */
function find(ref, label) {
  const at = ref.indexOf('|');
  const file = ref.slice(0, at);
  const text = ref.slice(at + 1);
  const i = linesOf(file).findIndex((l) => l.includes(text));
  if (i < 0) { problems.push(`${label}: "${text}" is not in ${file}`); return null; }
  return at2(file, i + 1);
}
const at2 = (file, line) => {
  const all = linesOf(file);
  return { file, line, from: Math.max(1, line - 2), code: all.slice(Math.max(0, line - 3), line + 4).map((l) => l.slice(0, 220)) };
};

// ---------- CSS: every rule with the line of each declaration ----------
const INTERESTING = /^(background(-color|-image)?|color|border(-color)?|font-size|font|border-radius)$/;
function cssRules(kind) {
  const out = [];
  const add = (css, file, offset) => postcss.parse(css).walkRules((r) => {
    if (r.parent.type === 'atrule' && r.parent.name.includes('keyframes')) return;
    const decls = [];
    r.walkDecls((d) => { if (INTERESTING.test(d.prop) || (d.prop.startsWith('--') && r.selector === ':root')) decls.push({ prop: d.prop, value: d.value, important: !!d.important, line: d.source.start.line + offset }); });
    if (decls.length) out.push({ selectors: r.selectors, media: r.parent.type === 'atrule' && r.parent.name === 'media' ? r.parent.params : null, file, decls });
  });
  if (kind === 'studio') for (const f of ['src/ui/layout.css', 'src/ui/dj.css', 'src/ui/retro.css']) add(linesOf(f).join('\n'), f, 0);
  else {
    const html = linesOf('index.html').join('\n');
    for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
      const start = m.index + m[0].indexOf('>') + 1;
      add(m[1], 'index.html', html.slice(0, start).split('\n').length - 1);
    }
  }
  return out;
}

/** Runs in the page: which declarations win for `el`. Good enough for this app's plain CSS (no layers or scopes). */
function winners(el, rules) {
  const weight = (s) => {
    const t = s.replace(/:not\(|:is\(/g, ' ').replace(/::[\w-]+/g, ' ');
    return (t.match(/#[\w-]+/g) ?? []).length * 1e4 + (t.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) ?? []).length * 100 + (t.match(/(^|[\s>+~])[a-z][\w-]*/g) ?? []).length;
  };
  const group = (p) => (p.startsWith('background') ? 'Background' : p.startsWith('border-radius') ? 'Corners' : p.startsWith('border') ? 'Border' : p.startsWith('font') ? 'Text size' : 'Text colour');
  const compute = (node) => {
    const best = {};
    rules.forEach((r, order) => {
      if (r.media && !matchMedia(r.media).matches) return;
      for (const s of r.selectors) {
        if (/::|:hover|:active|:focus/.test(s)) continue;
        let ok = false;
        try { ok = node.matches(s); } catch { /* not a selector this browser knows */ }
        if (!ok) continue;
        r.decls.forEach((d, k) => {
          if (d.prop.startsWith('--')) return;
          if (d.prop === 'font' && !/\d(px|em|rem|vw)|clamp/.test(d.value)) return;
          const g = group(d.prop);
          const score = (d.important ? 1e9 : 0) + weight(s) * 1e4 + order + k / 100;
          if (!best[g] || score >= best[g].score) best[g] = { score, file: r.file, line: d.line, value: d.value, prop: d.prop };
        });
      }
    });
    return best;
  };
  const own = compute(el);
  const empty = (d) => !d || /^(transparent|none|inherit)$/.test(d.value);
  const from = (key) => {
    for (let n = el.parentElement; n; n = n.parentElement) {
      const d = compute(n)[key];
      if (!empty(d)) return { ...d, parent: n.id ? `#${n.id}` : n.className && typeof n.className === 'string' ? `.${n.className.split(' ')[0]}` : n.tagName.toLowerCase() };
    }
    return null;
  };
  // the element's own rules first: that is where you would change it, even if it is see-through now
  const list = [];
  const put = (key, d) => d && list.push({ what: key, file: d.file, line: d.line, value: d.value, prop: d.prop, parent: d.parent });
  for (const key of ['Background', 'Text colour']) if (!empty(own[key])) put(key, own[key]);
  if (own.Border && !/^(0|none)/.test(own.Border.value)) put('Border', own.Border);
  if (own.Background && empty(own.Background)) put('Background (see-through now)', own.Background);
  put('Text size', own['Text size']);
  put('Corners', own.Corners);
  for (const key of ['Background', 'Text colour']) if (empty(own[key])) put(key, from(key));
  return list;
}

// ---------- screenshots ----------
async function shoot() {
  const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
  const base = process.env.MAP_URL ?? 'http://localhost:5173';
  const geo = existsSync(GEO) ? JSON.parse(readFileSync(GEO, 'utf8')) : {};
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const queue = SCREENS.filter((s) => !only || only.includes(s.id));
  const one = async (s) => {
    const ctx = await browser.newContext({ viewport: { width: s.size[0], height: s.size[1] }, deviceScaleFactor: s.clip ? 2 : 1.25 });
    // nothing leaves this computer except the web fonts (so no usage stats are sent)
    await ctx.route('**/*', (r) => { const u = r.request().url(); return u.startsWith(base) || /^(data|blob):|^https:\/\/fonts\./.test(u) ? r.continue() : r.abort(); });
    await ctx.addInitScript((fresh) => { try { localStorage.setItem('gsam.tipSeen', '1'); localStorage.setItem('gsam.tour', '1'); localStorage.setItem('gsam.tipsSeen', fresh ? '["paused"]' : '["view3d", "viewMap", "inside", "spatial", "world", "preset", "record", "clone", "remove", "spin", "spread", "kill", "skip", "speed", "watch", "attention", "output", "recentre", "calibration", "audioWaiting", "paused", "missedBall", "firstMove", "headphones", "shape", "ownMusic"]'); } catch { /* ignore */ } }, !!s.freshTips);
    const page = await ctx.newPage();
    await page.goto(base + s.url);
    if (s.url.includes('studio')) {
      await page.waitForSelector('#camOffer.open');
      await page.evaluate(() => document.querySelector('#detailSeg [data-mode="high"]').click()); // slow software rendering must not switch 3D off
      // a picture of one panel does not need the 3D view, which is slow to draw at these heights
      if (s.clip && s.id !== 'setup-look') await page.evaluate(() => document.querySelector('#qualitySeg [data-mode="low"]').click());
      if (!s.keepOffer) { await page.click('#coNo'); await page.waitForTimeout(3500); }
    }
    if (s.scroll) {
      await page.evaluate((sel) => { document.documentElement.style.scrollBehavior = 'auto'; document.querySelector(sel).scrollIntoView(); }, s.scroll);
      await page.waitForTimeout(400);
    }
    await s.setup?.(page);
    await page.waitForTimeout(1200);
    const box = s.clip ? await page.locator(s.clip).boundingBox() : { x: 0, y: 0, width: s.size[0], height: s.size[1] };
    const rules = cssRules(s.url.includes('studio') ? 'studio' : 'landing');
    const items = {};
    let bottom = 0;
    for (const [name, where] of s.items) {
      if (Array.isArray(where)) continue;
      const [sel, text] = where.includes(' >> nth=') ? [where] : where.split(' >> ');
      const loc = (text ? page.locator(sel, { hasText: text }) : page.locator(sel)).first();
      const b = (await loc.count()) ? await loc.boundingBox() : null;
      if (!b || !b.width) { problems.push(`${s.id} / ${name}: not on screen (${where})`); continue; }
      const x0 = Math.max(b.x, box.x), y0 = Math.max(b.y, box.y), x1 = Math.min(b.x + b.width, box.x + box.width), y1 = Math.min(b.y + b.height, box.y + box.height);
      if (x1 - x0 < 3 || y1 - y0 < 3) { problems.push(`${s.id} / ${name}: outside the picture`); continue; }
      if (where !== s.clip) bottom = Math.max(bottom, y1);
      const css = await loc.evaluate(new Function('el', 'rules', `return (${winners})(el, rules)`), rules);
      items[name] = { px: [x0 - box.x, y0 - box.y, x1 - x0, y1 - y0], css: css.map((c) => ({ ...c, text: linesOf(c.file)[c.line - 1] })) };
    }
    if (s.clip) box.height = Math.min(box.height, bottom - box.y + 24); // tall panels: cut the empty end off
    await page.screenshot({ path: resolve(HERE, `shots/${s.id}.jpg`), type: 'jpeg', quality: 82, clip: box });
    for (const it of Object.values(items)) {
      const [x, y, w, h] = it.px;
      it.box = [x / box.width, y / box.height, w / box.width, Math.min(h, box.height - y) / box.height].map((v) => +(v * 100).toFixed(2));
      delete it.px;
    }
    geo[s.id] = { w: Math.round(box.width), h: Math.round(box.height), items };
    console.log('shot', s.id, Object.keys(items).length);
    await ctx.close();
  };
  await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await one(queue.shift()); })); // three at a time
  await browser.close();
  writeFileSync(GEO, JSON.stringify(geo, null, 1));
}

// ---------- links ----------
/** A CSS line remembered from the last screenshots: the same text nearest to where it was, or the same selector/property. */
function relocate(c) {
  const all = linesOf(c.file);
  const near = (test) => all.reduce((best, l, i) => (test(l) && (best < 0 || Math.abs(i + 1 - c.line) < Math.abs(best + 1 - c.line)) ? i : best), -1);
  let i = near((l) => l === c.text);
  if (i < 0) { const head = c.text.split(c.text.includes('{') ? '{' : ':')[0]; i = near((l) => l.startsWith(head)); }
  return i < 0 ? c.line : i + 1;
}
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\([\d.,\s%/]+\)/gi;
const swatches = (s) => [...new Set(s.match(HEX) ?? [])].slice(0, 12);
const toList = (v) => (v ? [v].flat() : []);

function rootToken(name, rules) {
  let hit = null;
  for (const r of rules) if (r.selectors.includes(':root') && !r.media) for (const d of r.decls) if (d.prop === name) hit = { file: r.file, line: d.line, value: d.value };
  return hit;
}

/** Every message the app can show, read from the source: [{ title, rows: [{ name, file, line }] }]. */
function messages() {
  const out = { tip: [], hint: [], warn: [], info: [] };
  const lineAt = (text, i) => text.slice(0, i).split('\n').length;
  // the text of one argument, from `i` to the comma or bracket that ends it
  const argument = (t, i) => {
    let depth = 0, quote = '';
    for (let k = i; k < t.length; k++) {
      const c = t[k];
      if (quote) { if (c === '\\') k++; else if (c === quote) quote = ''; continue; }
      if ('\'"`'.includes(c)) quote = c;
      else if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { if (!depth) return t.slice(i, k); depth--; }
      else if (c === ',' && !depth) return t.slice(i, k);
    }
    return '';
  };
  const strings = (arg) => {
    const found = [];
    for (const m of arg.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:\$\{(?:[^{}`]|`[^`]*`)*\}|[^`\\])*)`/g)) {
      if (/[=!]==\s*$|join\($/.test(arg.slice(0, m.index))) continue; // compared with, not shown
      const text = (m[1] ?? m[2] ?? m[3]).replace(/\$\{(?:[^{}`]|`[^`]*`)*\}/g, '…').replace(/\\(.)/g, '$1').trim();
      if (/[a-z]{2}/i.test(text)) found.push(text);
    }
    return found;
  };
  for (const file of globSync('src/**/*.js', { cwd: ROOT }).sort()) {
    const text = linesOf(file).join('\n');
    for (const m of text.matchAll(/(?<!function )\btoast\(\s*/g)) {
      const start = m.index + m[0].length;
      const arg = argument(text, start);
      const rest = argument(`${text.slice(start + arg.length + 1)}`.trimStart(), 0);
      for (const name of strings(arg)) out[/warn: true/.test(rest) ? 'warn' : 'info'].push({ name, ...at2(file, lineAt(text, m.index)) });
    }
  }
  linesOf('src/ui/tips.js').forEach((l, i) => {
    const m = l.match(/^  (\w+): \{.*?title: (['"])(.*?)\2.*?text: (['"])(.*)\4 \}/);
    if (m) out[l.includes("kind: 'hint'") ? 'hint' : 'tip'].push({ name: `${m[3]}: ${m[5]}`, ...at2('src/ui/tips.js', i + 1) });
  });
  for (const file of ['src/input/camera.js', 'src/audio/liveCapture.js']) linesOf(file).forEach((l, i) => {
    for (const m of l.matchAll(/(['"])((?:(?!\1).)*\.)\1/g)) if (/ .* /.test(m[2])) out.warn.push({ name: m[2], ...at2(file, i + 1) });
  });
  return [['Tip cards: the first time you use something', out.tip], ['Hint cards: when someone looks stuck', out.hint], ['Warnings and problems', out.warn], ['Short messages', out.info]].map(([title, rows]) => ({ title, rows }));
}

function build() {
  if (!existsSync(GEO)) throw new Error('No screenshots yet: run with --shoot first');
  const geo = JSON.parse(readFileSync(GEO, 'utf8'));
  const css = { studio: cssRules('studio'), landing: cssRules('landing') };
  const screens = SCREENS.filter((s) => geo[s.id]).map((s) => {
    const kind = s.url.includes('studio') ? 'studio' : 'landing';
    const g = geo[s.id];
    const items = s.items.map(([name, where, x = {}]) => {
      const label = `${s.id} / ${name}`;
      const drawn = Array.isArray(where);
      const box = drawn ? where : g.items[name]?.box;
      if (!box) return null;
      const id = !drawn && where.match(/^#([\w-]+)$/)?.[1];
      const links = { color: [], layout: [], does: [] };
      const seen = new Set();
      const add = (k, what, l, extra = {}) => { if (l && !seen.has(`${k}${l.file}:${l.line}`)) { seen.add(`${k}${l.file}:${l.line}`); links[k].push({ what, ...l, ...extra }); } };

      for (const r of toList(x.color)) { const l = find(r, label); add('color', drawn || s.canvas ? 'Drawn colour' : 'Colour', l, l && { sw: swatches(linesOf(l.file)[l.line - 1]) }); }
      for (const c of drawn ? [] : g.items[name].css) {
        const line = relocate(c);
        const src = linesOf(c.file)[line - 1];
        const value = src.match(new RegExp(`(?:^|[\\s;{])${c.prop}\\s*:\\s*([^;}]+)`))?.[1] ?? c.value;
        const colourish = c.what !== 'Corners' && c.what !== 'Text size';
        add('color', c.what + (c.parent ? ` (from ${c.parent})` : ''), at2(c.file, line), { sw: colourish ? swatches(value) : [], value });
        for (const v of colourish ? value.matchAll(/var\((--[\w-]+)/g) : []) {
          const t = rootToken(v[1], css[kind]);
          if (t) add('color', `Theme colour ${v[1]} (changes it everywhere)`, at2(t.file, t.line), { sw: swatches(t.value), value: t.value });
        }
      }
      if (x.layout) for (const r of toList(x.layout)) add('layout', 'Layout and text', find(r, label));
      else if (id) add('layout', 'Layout and text', find(`${kind === 'studio' ? 'studio.html' : 'index.html'}|id="${id}"`, label));
      if (id && kind === 'studio') {
        const ui = linesOf('src/ui/ui.js');
        const i = ui.findIndex((l) => l.includes(`$('${id}').addEventListener(`));
        if (i >= 0) {
          add('does', 'Click handler', at2('src/ui/ui.js', i + 1));
          for (const m of ui.slice(i, i + 3).join('\n').split(/\n(?=\s*(?:\$|els)[.(])/)[0].matchAll(/actions\.(\w+)\(/g)) {
            const j = linesOf('src/main.js').findIndex((l) => new RegExp(`^  (async )?${m[1]}(\\(|:)`).test(l));
            if (j >= 0) add('does', `What it does: ${m[1]}`, at2('src/main.js', j + 1));
          }
        }
      }
      for (const r of toList(x.does)) add('does', 'Code', find(r, label));
      if (!links.color.length && !links.layout.length && !links.does.length) problems.push(`${label}: no links`);
      return { name, box, links };
    }).filter(Boolean);
    return { id: s.id, group: s.group, title: s.title, w: g.w, h: g.h, items, img: `data:image/jpeg;base64,${readFileSync(resolve(HERE, `shots/${s.id}.jpg`)).toString('base64')}` };
  });
  const colours = COLOURS.map(([title, rows]) => ({ title, rows: rows.map(([name, ref]) => {
    const l = find(ref, `Colours / ${name}`);
    if (!l) return null;
    let src = linesOf(l.file)[l.line - 1];
    if (!swatches(src).length) src = linesOf(l.file).slice(l.line - 1, l.line + 6).join(' ');
    let sw = swatches(src);
    if (ref === COLOURS[1][1][0][1]) sw = src.match(/\[([^\]]+)/)[1].split(',').map((h) => `hsl(${h.trim()} 90% 62%)`);
    const rgb = src.match(/^const \w+ = \[([\d., ]+)\]/);
    if (rgb && /HORIZON|WARM/.test(src)) sw = [`rgb(${rgb[1].split(',').map((v) => Math.round(v * 255)).join(',')})`];
    return { name, ...l, sw };
  }).filter(Boolean) }));
  const msgs = messages();
  const data = JSON.stringify({ screens, colours, messages: msgs, root: ROOT }).replace(/</g, '\\u003c');
  writeFileSync(resolve(ROOT, 'CODE_MAP.html'), readFileSync(resolve(HERE, 'template.html'), 'utf8').replace('/*DATA*/null', () => data));
  console.log(`CODE_MAP.html: ${screens.length} screens, ${screens.reduce((n, s) => n + s.items.length, 0)} components, ${msgs.reduce((n, g) => n + g.rows.length, 0)} messages`);
}

if (process.argv.includes('--shoot')) await shoot();
build();
if (problems.length) { console.log(`\n${problems.length} to fix:`); for (const p of problems) console.log(' -', p); process.exitCode = 1; }
