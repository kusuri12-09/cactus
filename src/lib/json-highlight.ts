import { tagHighlighter, tags } from '@lezer/highlight';

export const jsonHighlighter = tagHighlighter([
  { tag: tags.propertyName, class: 'json-key' },
  { tag: tags.string, class: 'json-string' },
  { tag: tags.number, class: 'json-number' },
  { tag: [tags.bool, tags.null], class: 'json-literal' },
  { tag: tags.punctuation, class: 'json-punctuation' },
]);
