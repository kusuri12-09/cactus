import { readBook } from '@/lib/book-server';
import { bookMetadata, publicQuestion } from '@/lib/public-data';
import { apiFailure, identity } from '@/lib/supabase/server';
import { latest } from '@/lib/domain';
import { getBookPresentation } from '@/lib/book-presentation';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const view = new URL(request.url).searchParams.get('view');
    if (view === 'edit') await identity(true);
    const book = await readBook((await params).id);
    const value =
      view === 'edit'
        ? { ...book, content: 'editor' }
        : view === 'questions'
          ? {
              ...book,
              content: 'questions',
              revisions: [
                { ...latest(book), questions: latest(book).questions.map(publicQuestion) },
              ],
            }
          : bookMetadata(book);
    return Response.json(
      { book: value, ...(await getBookPresentation([book.id])) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return apiFailure(error);
  }
}
