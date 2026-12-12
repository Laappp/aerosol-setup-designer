import { describe, expect, it } from 'vitest';
import { inline, parseMarkdown, sections, slug } from './markdown';
import { METHOD, methodBlocks } from './methods';

describe('README reader', () => {
  it('reads headings, paragraphs, lists, tables and code', () => {
    const md = [
      '### Reynolds number',
      '',
      'The flow is **laminar** up to `2300`, see [Hinds](https://example.org).',
      '',
      '```',
      'Re = 4 ρ Q / (π μ d)',
      '```',
      '',
      '- one',
      '- two',
      '',
      '| Quantity | Value |',
      '| -------- | ----- |',
      '| μ        | 1.81  |',
    ].join('\n');
    const b = parseMarkdown(md);
    expect(b.map((x) => x.kind)).toEqual(['heading', 'para', 'code', 'list', 'table']);
    expect(b[0]).toEqual({ kind: 'heading', level: 3, text: 'Reynolds number', id: 'reynolds-number' });
    expect(b[1]).toEqual({
      kind: 'para',
      parts: [
        { kind: 'text', text: 'The flow is ' },
        { kind: 'bold', text: 'laminar' },
        { kind: 'text', text: ' up to ' },
        { kind: 'code', text: '2300' },
        { kind: 'text', text: ', see ' },
        { kind: 'link', text: 'Hinds', href: 'https://example.org' },
        { kind: 'text', text: '.' },
      ],
    });
    expect(b[2]).toEqual({ kind: 'code', text: 'Re = 4 ρ Q / (π μ d)' });
    expect(b[4]).toMatchObject({ kind: 'table', rows: [[[{ text: 'μ' }], [{ text: '1.81' }]]] });
  });

  it('makes heading ids as GitHub does', () => {
    expect(slug('Velocity, volume and residence time')).toBe('velocity-volume-and-residence-time');
    expect(inline('plain')).toEqual([{ kind: 'text', text: 'plain' }]);
  });

  it('takes only the asked sections, and a ## inside code does not end one', () => {
    const md = '## A\na\n```\n## not a heading\n```\n## B\nb\n## C\nc';
    expect(sections(md, ['A', 'C'])).toBe('## A\na\n```\n## not a heading\n```\n## C\nc');
  });

  it('takes a level-3 section on its own as level 2, up to the next heading of its level', () => {
    const md = '## Sources\n### Literature\n- x\n### Web pages\n- y';
    expect(sections(md, ['Literature'])).toBe('## Literature\n- x');
  });

  it('reads italic text and bare links', () => {
    expect(inline('Fuchs *(settling)* <https://a.org/x>')).toEqual([
      { kind: 'text', text: 'Fuchs ' },
      { kind: 'italic', text: '(settling)' },
      { kind: 'text', text: ' ' },
      { kind: 'link', text: 'https://a.org/x', href: 'https://a.org/x' },
    ]);
    // A lone star, as in "n × m" written with *, stays text.
    expect(inline('a * b')).toEqual([{ kind: 'text', text: 'a * b' }]);
  });

  it('finds in the README every part that a calculated value points to', () => {
    const ids = new Set(methodBlocks().flatMap((b) => (b.kind === 'heading' ? [b.id] : [])));
    for (const id of Object.values(METHOD)) expect(ids, id).toContain(id);
    expect(methodBlocks()[0]).toMatchObject({ kind: 'heading', text: 'How the results are calculated' });
  });
});
