/**
 * The part of Markdown that the README uses, read into blocks so the app can show sections of it.
 * Headings, paragraphs, lists, tables and code blocks; inside them bold, italic, code and links.
 */

export type Inline = { kind: 'text' | 'bold' | 'italic' | 'code'; text: string } | { kind: 'link'; text: string; href: string };

export type Block =
  | { kind: 'heading'; level: number; text: string; id: string }
  | { kind: 'para'; parts: Inline[] }
  | { kind: 'list'; items: Inline[][] }
  | { kind: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { kind: 'code'; text: string };

/** Id of a heading, as GitHub makes it: "Velocity, volume and residence time" → "velocity-volume-and-residence-time". */
export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|<https?:\/\/[^>\s]+>)/;

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  for (const part of text.split(INLINE)) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) out.push({ kind: 'bold', text: part.slice(2, -2) });
    else if (part.startsWith('*') && part.endsWith('*') && part.length > 2) out.push({ kind: 'italic', text: part.slice(1, -1) });
    else if (part.startsWith('`') && part.endsWith('`') && part.length > 2) out.push({ kind: 'code', text: part.slice(1, -1) });
    else if (/^<https?:\/\/[^>\s]+>$/.test(part)) out.push({ kind: 'link', text: part.slice(1, -1), href: part.slice(1, -1) });
    else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
      out.push(link ? { kind: 'link', text: link[1], href: link[2] } : { kind: 'text', text: part });
    }
  }
  return out;
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => inline(c.trim()));

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
    } else if (line.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
      i++;
      blocks.push({ kind: 'code', text: code.join('\n') });
    } else if (/^#{1,6} /.test(line)) {
      const [, hashes, text] = /^(#+) (.*)$/.exec(line)!;
      blocks.push({ kind: 'heading', level: hashes.length, text: text.trim(), id: slug(text) });
      i++;
    } else if (line.trimStart().startsWith('|')) {
      const rows: string[] = [];
      for (; i < lines.length && lines[i].trimStart().startsWith('|'); i++) rows.push(lines[i]);
      // The second line only says how the columns are aligned.
      const body = rows.slice(1).filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r));
      blocks.push({ kind: 'table', head: cells(rows[0]), rows: body.map(cells) });
    } else if (/^\s*- /.test(line)) {
      const items: Inline[][] = [];
      for (; i < lines.length && /^\s*- /.test(lines[i]); i++) items.push(inline(lines[i].replace(/^\s*- /, '')));
      blocks.push({ kind: 'list', items });
    } else {
      const text: string[] = [];
      for (; i < lines.length && lines[i].trim() && !/^(#{1,6} |```|\s*\||\s*- )/.test(lines[i]); i++) text.push(lines[i].trim());
      blocks.push({ kind: 'para', parts: inline(text.join(' ')) });
    }
  }
  return blocks;
}

/**
 * The text of the sections with these titles, each from its heading to the next heading of the same or a higher level.
 * A level-3 section taken on its own, out of its level-2 section, is made level 2.
 */
export function sections(md: string, titles: string[]): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  /** Level of the heading of the section being kept; 0 = none. */
  let keep = 0;
  let fenced = false;
  for (const line of lines) {
    if (line.startsWith('```')) fenced = !fenced;
    const h = fenced ? null : /^(#{2,3}) (.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      if (keep && level <= keep) keep = 0;
      if (!keep && titles.includes(h[2].trim())) {
        keep = level;
        out.push(`## ${h[2].trim()}`);
        continue;
      }
    }
    if (keep) out.push(line);
  }
  return out.join('\n');
}
