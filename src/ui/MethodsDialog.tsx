import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { Block, Inline } from './markdown';
import { methodBlocks } from './methods';

function Text({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.kind === 'bold' ? (
          <b key={i}>{p.text}</b>
        ) : p.kind === 'italic' ? (
          <i key={i}>{p.text}</i>
        ) : p.kind === 'code' ? (
          <code key={i}>{p.text}</code>
        ) : p.kind === 'link' ? (
          <a key={i} href={p.href} target="_blank" rel="noreferrer">
            {p.text}
          </a>
        ) : (
          p.text
        ),
      )}
    </>
  );
}

function render(b: Block, i: number): ReactNode {
  switch (b.kind) {
    case 'heading':
      return b.level <= 2 ? (
        <h2 key={i} id={`m-${b.id}`}>
          {b.text}
        </h2>
      ) : (
        <h3 key={i} id={`m-${b.id}`}>
          {b.text}
        </h3>
      );
    case 'para':
      return (
        <p key={i}>
          <Text parts={b.parts} />
        </p>
      );
    case 'list':
      return (
        <ul key={i}>
          {b.items.map((item, j) => (
            <li key={j}>
              <Text parts={item} />
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <table key={i}>
          <thead>
            <tr>
              {b.head.map((c, j) => (
                <th key={j}>
                  <Text parts={c} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, j) => (
              <tr key={j}>
                {r.map((c, k) => (
                  <td key={k}>
                    <Text parts={c} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'code':
      return <pre key={i}>{b.text}</pre>;
  }
}

/**
 * How the results are calculated: the formulas, constants and limits, as the README gives them.
 * Opened with a section id, it starts at that part and marks it.
 */
export function MethodsDialog({ section, onClose }: { section: string; onClose: () => void }) {
  const blocks = useMemo(methodBlocks, []);
  // The first heading is the title of the window.
  const [title, ...body] = blocks;
  const contents = body.filter((b): b is Extract<Block, { kind: 'heading' }> => b.kind === 'heading');
  const bodyRef = useRef<HTMLDivElement>(null);

  const go = (id: string) => {
    const el = bodyRef.current?.querySelector<HTMLElement>(`#m-${id}`);
    if (!el || !bodyRef.current) return;
    bodyRef.current.scrollTop = el.offsetTop - 8;
    // The part the user asked for is marked for a moment.
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  };

  useEffect(() => {
    if (section) go(section);
  }, [section]);

  // As in the About window: Escape closes it, and no key reaches the drawing behind it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="overlay" onPointerDown={onClose}>
      <div className="dialog methods" role="dialog" aria-modal="true" aria-labelledby="methods-title" onPointerDown={(e) => e.stopPropagation()}>
        <div className="methods-head">
          <div className="title" id="methods-title">
            {title?.kind === 'heading' ? title.text : 'How the results are calculated'}
          </div>
          <button type="button" className="mini" title="Close (Esc)" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <nav className="methods-contents" aria-label="Contents">
          {contents.map((h) => (
            <button type="button" key={h.id} className={h.level <= 2 ? 'link major' : 'link'} onClick={() => go(h.id)}>
              {h.text}
            </button>
          ))}
        </nav>
        <div className="methods-body" ref={bodyRef}>
          {body.map(render)}
        </div>
      </div>
    </div>
  );
}
