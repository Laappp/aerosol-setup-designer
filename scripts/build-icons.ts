/**
 * Writes public/icons.js from the Aerosol icon project.
 *
 *   npm run icons -- [folder of the icon project]     (default: aerosol-icon-project)
 *
 * The icons are under the MIT license of the icon project: they go into a file of their own,
 * which index.html loads beside the app, with their license notice in public/ICONS_LICENSE.txt.
 *
 * It reads the icon project's manifest, docs/icons.json (one entry per icon), and the SVG file each
 * entry names. An entry's setup_designer_ids say which components show its icon; icons.js carries
 * these matches as SETUP_ICON_MATCHES. A component without a match falls back to the icon its
 * entry in components.js names.
 *
 * The icon project generates icons.json from its metadata (python tools/build_manifest.py, also
 * run by its CI on every push). After editing that metadata locally, run it before this script.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { convertIcon } from '../src/library/iconSvg.ts';

const dir = process.argv[2] ?? 'aerosol-icon-project';
const manifestPath = join(dir, 'docs', 'icons.json');
if (!existsSync(manifestPath)) {
  console.error(`No ${manifestPath}. Run python tools/build_manifest.py in the icon project first.`);
  process.exit(1);
}

interface Entry { id?: unknown; file?: unknown; name?: unknown; setup_designer_ids?: unknown }
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { icons?: unknown };
if (!Array.isArray(manifest.icons)) {
  console.error(`${manifestPath} has no list of icons.`);
  process.exit(1);
}
const entries = (manifest.icons as unknown[]).filter((e): e is Entry => !!e && typeof e === 'object' && typeof (e as Entry).id === 'string');
const list = (v: unknown): string[] => (Array.isArray(v) ? v : v == null ? [] : [v]).map((x) => String(x).trim()).filter(Boolean);

const icons: Record<string, { name: string; viewBox: string; frame: string; body: string }> = {};
for (const e of [...entries].sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1))) {
  const id = String(e.id);
  const file = join(dir, typeof e.file === 'string' ? e.file : join('svg', `${id}.svg`));
  try {
    if (!existsSync(file)) throw new Error(`is missing (${file})`);
    icons[id] = { name: typeof e.name === 'string' && e.name ? e.name : id, ...convertIcon(readFileSync(file, 'utf8'), `icon-${id}`) };
  } catch (err) {
    console.warn(`Left out ${id}: it ${(err as Error).message}.`);
  }
}

// Ids the app knows: the entries of components.js and the basic and generic parts of builtin.ts.
(globalThis as { window?: unknown }).window = globalThis;
await import('../public/components.js');
const known = new Set<string>([
  ...((globalThis as { SETUP_COMPONENTS?: { id?: unknown }[] }).SETUP_COMPONENTS ?? []).map((e) => String(e.id)),
  ...[...readFileSync('src/library/builtin.ts', 'utf8').matchAll(/\bid: '([^']+)'/g)].map((m) => m[1]),
]);

const matches: Record<string, string> = {};
for (const e of entries) {
  const icon = String(e.id);
  const ids = list(e.setup_designer_ids);
  if (ids.length && !icons[icon]) {
    console.warn(`icons.json: "${icon}" lists components, but the icon could not be read.`);
    continue;
  }
  for (const id of ids) {
    if (matches[id]) console.warn(`icons.json: "${id}" is listed for "${matches[id]}" and for "${icon}"; it keeps "${matches[id]}".`);
    else {
      if (!known.has(id)) console.warn(`icons.json: "${id}" (for "${icon}") is not a component id of the app.`);
      matches[id] = icon;
    }
  }
}

const header = `// Instrument icons of the Aerosol Setup Designer, from the Aerosol icon project:
// https://github.com/tsipkens/aerosol-icon-project, https://doi.org/10.5281/zenodo.22691988
//
// The icons are licensed under the MIT license of the icon project: see ICONS_LICENSE.txt beside
// this file. The app itself is under the MIT license too (LICENSE.txt). This file must sit in
// the same folder as index.html; without it the app works the same, without icons.
//
// Written by scripts/build-icons.ts; do not edit by hand. SETUP_ICON_MATCHES gives the icon of each
// component, from setup_designer_ids in the icon project's docs/icons.json. A component that is not
// listed there shows the icon its entry in components.js names, for example icon: 'cpc-2'.
`;
const lines = (o: Record<string, unknown>) => Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n');
writeFileSync('public/icons.js', `${header}window.SETUP_ICONS = {\n${lines(icons)}\n};\n\nwindow.SETUP_ICON_MATCHES = {\n${lines(Object.fromEntries(Object.entries(matches).sort(([a], [b]) => a.localeCompare(b))))}\n};\n`);
console.log(`Wrote public/icons.js with ${Object.keys(icons).length} icons and ${Object.keys(matches).length} matches.`);
