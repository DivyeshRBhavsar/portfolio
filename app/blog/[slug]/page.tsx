import fs from 'fs';
import path from 'path';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Atkinson_Hyperlegible, Literata } from 'next/font/google';
import type { ComponentProps } from 'react';
import { MDXRemote } from 'next-mdx-remote/rsc';
import remarkGfm from 'remark-gfm';
import { getAllPosts, getPostBySlug } from '@/lib/posts';
import PostMetaLine from '@/components/blog/PostMetaLine';
import { WorkBadge } from '@/components/blog/PostCard';
import ReadingRoom from '@/components/blog/ReadingRoom';
import { blogResultsHeading, blogTableLabel, contactDiscussPost } from '@/components/character/luffyLines';
import { headingComponents } from '@/components/blog/mdxHeadings';

/** Markdown tables (remark-gfm): a focusable box that scrolls sideways on narrow screens. */
function PostTable(props: ComponentProps<'table'>) {
  return (
    <div className="post-table" role="region" aria-label={blogTableLabel} tabIndex={0}>
      <table {...props} />
    </div>
  );
}

/** The site's link-preview image (app/opengraph-image.png) and its alt text, for posts. */
const SITE_IMAGE = {
  url: '/opengraph-image.png',
  width: 1200,
  height: 630,
  type: 'image/png',
  alt: fs.readFileSync(path.join(process.cwd(), 'app', 'opengraph-image.alt.txt'), 'utf-8').trim(),
};

// Reader fonts ("Aa"), for post pages only. preload: false, so a font file is fetched
// only when the reader picks it (the CSS that uses it is in app/globals.css).
const serif = Literata({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-reader-serif',
  display: 'swap',
  preload: false,
});

const dyslexic = Atkinson_Hyperlegible({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-reader-dyslexic',
  display: 'swap',
  preload: false,
});

export function generateStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return {};
  return {
    title: `${post.meta.title} — Divyesh Bhavsar`,
    description: post.meta.summary,
    // A post's own openGraph replaces the site's (and with it the image from
    // app/opengraph-image.png), so the site image is added back here, with the same alt.
    openGraph: {
      type: 'article',
      title: post.meta.title,
      description: post.meta.summary,
      publishedTime: post.meta.date || undefined,
      tags: post.meta.tags,
      images: [SITE_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.meta.title,
      description: post.meta.summary,
      images: [SITE_IMAGE],
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();
  const work = post.meta.work;
  const workLine = work ? [work.company, work.role, work.period].filter(Boolean).join(' · ') : '';

  return (
    <ReadingRoom
      slug={slug}
      minutes={post.meta.readingMinutes}
      headings={post.headings}
      fontClassName={`${serif.variable} ${dyslexic.variable}`}
    >
      {/* data-visit-label: VisitTracker remembers the post by its title (home "Continue"). */}
      <article data-visit-label={post.meta.title}>
        <header className="mb-10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Link href="/blog" className="font-mono text-sm text-red-deep hover:underline">
              / blog
            </Link>
            {work && <WorkBadge />}
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold text-ink sm:text-4xl">
            {post.meta.title}
          </h1>
          {workLine && <p className="mt-3 font-medium text-ink">{workLine}</p>}
          <PostMetaLine post={post.meta} className="mt-4 text-sm" />
          {work && work.results.length > 0 && (
            <section aria-labelledby="post-results" className="mt-6 rounded-xl border-2 border-ink/15 p-4 sm:p-5">
              <h2 id="post-results" className="font-mono text-xs uppercase tracking-wide text-ink-muted">
                {blogResultsHeading}
              </h2>
              <ul className="mt-2 space-y-1.5">
                {work.results.map((result) => (
                  <li key={result} className="flex gap-2 text-ink">
                    <span aria-hidden="true" className="text-red-deep">✓</span>
                    <span className="min-w-0">{result}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </header>
        <div className="reader-body prose prose-neutral max-w-none prose-headings:font-display prose-headings:text-ink prose-p:text-ink prose-li:text-ink prose-strong:text-ink prose-a:text-red-deep prose-th:text-ink prose-td:text-ink">
          <MDXRemote
            source={post.content}
            components={{ ...headingComponents(), table: PostTable }}
            // singleTilde: false, so "~1 s" or "~45%" is never strikethrough (only "~~").
            options={{ mdxOptions: { remarkPlugins: [[remarkGfm, { singleTilde: false }]] } }}
          />
        </div>
        <footer className="mt-12 border-t-2 border-ink/10 pt-6">
          <Link
            href={`/contact?purpose=question&about=${encodeURIComponent(slug)}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-ink bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-sun hover:text-on-sun"
          >
            💬 {contactDiscussPost}
          </Link>
        </footer>
      </article>
    </ReadingRoom>
  );
}
