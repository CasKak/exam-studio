import React from 'react';

interface MarkdownContentProps {
  text: string;
  className?: string;
}

/**
 * Lightweight, zero-dependency Markdown renderer tailored for exam stems,
 * pseudocode blocks, numbered lists, and Markdown tables.
 */
export const MarkdownContent: React.FC<MarkdownContentProps> = ({ text, className = '' }) => {
  if (!text) return null;

  // Split by fenced code blocks first
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className={`space-y-2.5 leading-relaxed ${className}`}>
      {parts.map((part, idx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\r?\n/, '');
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-lg border px-4 py-3 text-[13px] leading-6 font-mono"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <code>{inner}</code>
            </pre>
          );
        }

        const lines = part.split(/\r?\n/);
        const nodes: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i];
          // Check Markdown table
          if (
            line.trim().startsWith('|') &&
            i + 1 < lines.length &&
            /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())
          ) {
            const tableLines: string[] = [];
            while (i < lines.length && lines[i].trim().startsWith('|')) {
              tableLines.push(lines[i].trim());
              i++;
            }
            const parseRow = (row: string) =>
              row
                .replace(/^\|/, '')
                .replace(/\|$/, '')
                .split('|')
                .map((c) => c.trim());
            const headers = parseRow(tableLines[0]);
            const bodyRows = tableLines.slice(2).map(parseRow);
            nodes.push(
              <div key={`tbl-${i}`} className="overflow-x-auto my-2">
                <table
                  className="w-full border-collapse text-sm"
                  style={{ borderColor: 'var(--border-default)' }}
                >
                  <thead>
                    <tr style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      {headers.map((h, hi) => (
                        <th
                          key={hi}
                          className="border px-3 py-1.5 text-left font-semibold"
                          style={{ borderColor: 'var(--border-default)' }}
                        >
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bodyRows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => (
                          <td
                            key={ci}
                            className="border px-3 py-1.5 tabular-nums"
                            style={{ borderColor: 'var(--border-default)' }}
                          >
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>,
            );
            continue;
          }

          if (line.trim()) {
            nodes.push(
              <p key={`p-${i}`} className="m-0 whitespace-pre-wrap break-words">
                {renderInline(line)}
              </p>,
            );
          }
          i++;
        }

        return <React.Fragment key={idx}>{nodes}</React.Fragment>;
      })}
    </div>
  );
};

function renderInline(line: string): React.ReactNode {
  // Handle inline `code` and **bold**
  const tokens = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded px-1.5 py-0.5 text-[0.9em] font-mono"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}
