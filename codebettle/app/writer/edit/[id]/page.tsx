import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getBlogPostById } from '@/lib/db/blog';
import WriterArticleForm from '@/components/blog/WriterArticleForm';

/** Edit own article with the rich editor. Plain-text articles open
 * as paragraphs so nothing is lost. */
export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect('/auth/login');
  const { id } = await params;
  const post = await getBlogPostById(id);
  if (!post || post.authorId !== session.id) notFound();
  const isHtml = /<[a-z][\s\S]*>/i.test(post.content);
  const initialContent = isHtml
    ? post.content
    : post.content.split('\n\n').map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`).join('');
  return <WriterArticleForm articleId={post.id} initialTitle={post.title} initialContent={initialContent} />;
}
