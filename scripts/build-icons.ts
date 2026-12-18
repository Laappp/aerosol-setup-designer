/**
 * Writes public/icons.js from the SVG files of the Aerosol icon project.
 *
 *   npm run icons -- [folder of the icon project]     (default: aerosol-icon-project)
 *
 * The icons are under the GPL-3.0, apart from the app (MIT): they go into a file of their own,
 * which index.html loads beside the app, with their license in public/ICONS_LICENSE.txt.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { convertIcon } from '../src/library/iconSvg.ts';

const dir = process.argv[2] ?? 'aerosol-icon-project';
const svgDir = join(dir, 'svg');
if (!existsSync(svgDir)) {
  console.error(`No svg folder in ${dir}.`);
  process.exit(1);
}

// meta.json names some of the icons; the others are named by their file.
const names = new Map<string, string>();
const metaPath = join(dir, 'docs', 'meta.json');
if (existsSync(metaPath)) {
  const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as { icons?: { file?: string; name?: string; shortName?: string }[] };
  for (const m of meta.icons ?? []) if (m.file && m.name) names.set(basename(m.file, '.svg'), m.shortName && m.shortName !== m.name ? `${m.name} (${m.shortName})` : m.name);
}

const icons: Record<string, { name: string; viewBox: string; body: string }> = {};
for (const file of readdirSync(svgDir).filter((f) => f.endsWith('.svg')).sort()) {
  const id = basename(file, '.svg');
  try {
    icons[id] = { name: names.get(id) ?? id, ...convertIcon(readFileSync(join(svgDir, file), 'utf8'), `icon-${id}`) };
  } catch (err) {
    console.warn(`Left out ${file}: it ${(err as Error).message}.`);
  }
}

const header = `// Instrument icons of the Aerosol Setup Designer, from the Aerosol icon project:
// https://github.com/tsipkens/aerosol-icon-project, https://doi.org/10.5281/zenodo.22691988
//
// The icons are licensed under the GNU General Public License version 3: see ICONS_LICENSE.txt
// beside this file. The app itself is under the MIT license (LICENSE.txt). This file must sit in
// the same folder as index.html; without it the app works the same, without icons.
//
// Written by scripts/build-icons.ts; do not edit by hand. An entry in components.js picks an icon
// by its name here, for example icon: 'cpc'.
`;
writeFileSync('public/icons.js', `${header}window.SETUP_ICONS = {\n${Object.entries(icons).map(([id, icon]) => `  ${JSON.stringify(id)}: ${JSON.stringify(icon)},`).join('\n')}\n};\n`);
console.log(`Wrote public/icons.js with ${Object.keys(icons).length} icons.`);
