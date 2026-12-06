'use client';

import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const extensions = [
  json(),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: tags.propertyName, color: 'light-dark(#236a94, #8cc5ee)' },
      { tag: tags.string, color: 'light-dark(#347038, #b5d697)' },
      { tag: tags.number, color: 'light-dark(#98531b, #edbf83)' },
      { tag: [tags.bool, tags.null], color: 'light-dark(#8656a3, #d4a4e5)' },
      { tag: tags.punctuation, color: 'var(--muted)' },
    ]),
  ),
  EditorView.contentAttributes.of({
    'aria-label': 'JSON 내용',
    'aria-describedby': 'json-editor-keyboard-help',
    spellcheck: 'false',
    autocapitalize: 'off',
    autocorrect: 'off',
  }),
  EditorView.theme({
    '&': {
      backgroundColor: 'var(--ground)',
      color: 'var(--text)',
      border: '1px solid var(--control)',
      borderRadius: '6px',
      overflow: 'hidden',
    },
    '&.cm-focused': { outline: '2px solid var(--accent)', outlineOffset: '1px' },
    '.cm-scroller': {
      fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
      fontSize: '13px',
      lineHeight: '1.75',
      overflow: 'auto',
    },
    '.cm-content': { padding: '12px 0', caretColor: 'var(--text)' },
    '.cm-line': { padding: '0 12px' },
    '.cm-gutters': {
      backgroundColor: 'var(--surface)',
      color: 'var(--muted)',
      borderColor: 'var(--border)',
    },
    '.cm-activeLine, .cm-activeLineGutter': {
      backgroundColor: 'color-mix(in srgb, var(--accent) 8%, transparent)',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
      backgroundColor: 'color-mix(in srgb, var(--accent) 25%, transparent)',
    },
    '.cm-cursor': { borderLeftColor: 'var(--text)' },
    '.cm-matchingBracket': {
      backgroundColor: 'var(--selected)',
      outline: '1px solid var(--accent)',
    },
    '.cm-panels, .cm-tooltip': {
      backgroundColor: 'var(--surface)',
      color: 'var(--text)',
      borderColor: 'var(--border)',
    },
  }),
];

export function JsonEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="json-editor-field">
      <span>JSON 내용</span>
      <CodeMirror
        className="json-code-editor"
        value={value}
        onChange={onChange}
        height="min(380px, 45dvh)"
        theme="none"
        extensions={extensions}
        basicSetup={{ tabSize: 2, autocompletion: false }}
        indentWithTab
      />
      <small id="json-editor-keyboard-help" className="muted">
        Tab: 들여쓰기 · Ctrl+M (Mac: ⇧⌥M): Tab 이동 전환
      </small>
    </div>
  );
}
