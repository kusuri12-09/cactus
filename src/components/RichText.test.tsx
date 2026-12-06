import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RichText } from './RichText';

describe('problem formatting', () => {
  it('renders Markdown, inline code, fenced code and LaTeX', () => {
    const html = renderToStaticMarkup(
      <RichText>
        {'**강조** `mean()`\n\n```python\nprint(1)\n```\n\n$x^2$\n\n$$\nx+1\n$$'}
      </RichText>,
    );
    expect(html).toContain('<strong>강조</strong>');
    expect(html).toContain('<code>mean()</code>');
    expect(html).toContain('language-python');
    expect(html).toContain('katex-display');
    expect(html).toContain('katex-mathml');
  });

  it('keeps blank inputs inside prose, inline code and code blocks', () => {
    const html = renderToStaticMarkup(
      <RichText blank={(id) => <input aria-label={id} />}>
        {'답: (ㄱ)\n\n`(ㄴ)`\n\n```python\nx = (ㄷ)\n```'}
      </RichText>,
    );
    for (const id of ['ㄱ', 'ㄴ', 'ㄷ']) expect(html).toContain(`aria-label="${id}"`);
    expect(html.match(/<input/g)).toHaveLength(3);
    expect(html).toContain('language-python');
  });

  it('does not render author-provided HTML or executable links', () => {
    const html = renderToStaticMarkup(
      <RichText>{'<script>alert(1)</script>\n\n[링크](javascript:alert%281%29)'}</RichText>,
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('href="javascript:');
  });
});
