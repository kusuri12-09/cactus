'use client';

import Link from 'next/link';
import { BookOpen, ThumbsUp } from 'lucide-react';
import { useStore } from './StoreProvider';
import { Cover, Verified, Avatar } from './Common';
import { latest, questionCount, workbookAuthor, type Workbook } from '@/lib/domain';
import { voteTotals } from '@/lib/votes';

export function BookCard({ book }: { book: Workbook }) {
  const { state } = useStore();
  const revision = latest(book);
  const { likes } = voteTotals(state, book.id);
  return (
    <article className="book-card">
      <Cover revision={revision} />
      <div className="book-card-body">
        <div className="book-card-eyebrow">
          {book.certified && <Verified />}
          <span className="card-subject">
            <BookOpen size={14} />
            {questionCount(revision)}문항
          </span>
        </div>
        <h3 className="workbook-heading">
          <Link className="book-card-link" href={`/books/${book.id}`}>
            {revision.title}
          </Link>
        </h3>
        <div className="tags">
          {revision.tags.map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </div>
        <div className="book-card-footer">
          <span>
            <Avatar
              name={workbookAuthor(book, state)}
              image={
                state.user?.id === book.authorId
                  ? state.user.avatar
                  : state.authorAvatars?.[book.authorId]
              }
            />
            {workbookAuthor(book, state)}
          </span>
          <span>
            <ThumbsUp size={14} />
            {likes}
          </span>
        </div>
      </div>
    </article>
  );
}
