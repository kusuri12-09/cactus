const defaultCovers = new Map(
  ['data', 'code', 'math', 'science', 'leaf', 'graph'].map((subject) => [
    subject,
    `/covers/${subject}.webp`,
  ]),
);

export function coverSource(cover: string, subject: string): string {
  return cover || defaultCovers.get(subject) || '/covers/data.webp';
}
