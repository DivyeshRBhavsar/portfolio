import Link from 'next/link';
import { homeReadPostPrefix, homeWatchStoryPrefix } from '@/components/character/luffyLines';
import type { PostRef, StoryRef } from '@/lib/lifeStoryTypes';

/**
 * A named link to a project story: an optional muted label, then the project's name in
 * the accent colour with a small ▶ after it. Screen readers hear
 * "Watch the story: <name>". Story mode opens on /projects/<slug>.
 */
export function NamedStoryLink({
  href,
  name,
  label,
  className = '',
}: {
  href: string;
  name: string;
  label?: string;
  className?: string;
}) {
  return (
    <p className={`flex flex-wrap items-center gap-x-2 text-sm sm:text-base ${className}`}>
      {label && <span className="text-ink-muted">{label}</span>}
      <Link
        href={href}
        aria-label={`${homeWatchStoryPrefix}: ${name}`}
        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-red-deep underline-offset-4 hover:underline"
      >
        {name}
        <span aria-hidden="true" className="text-xs">▶</span>
      </Link>
    </p>
  );
}

/**
 * A named link to a blog post, styled like NamedStoryLink but with → instead of ▶ (a post
 * is read, a story is watched). Screen readers hear "Read the post: <title>".
 */
export function NamedPostLink({
  post,
  label,
  className = '',
}: {
  post: PostRef;
  label?: string;
  className?: string;
}) {
  return (
    <p className={`flex flex-wrap items-center gap-x-2 text-sm sm:text-base ${className}`}>
      {label && <span className="text-ink-muted">{label}</span>}
      <Link
        href={post.href}
        aria-label={`${homeReadPostPrefix}: ${post.title}`}
        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-red-deep underline-offset-4 hover:underline"
      >
        <span>
          {post.title}
          <span aria-hidden="true" className="ml-1.5">→</span>
        </span>
      </Link>
    </p>
  );
}

/** A list of named story links (each shows the story's title). */
export default function StoryLinks({ stories, className = '' }: { stories: StoryRef[]; className?: string }) {
  if (stories.length === 0) return null;
  return (
    <ul className={`flex flex-wrap gap-x-5 ${className}`}>
      {stories.map((story) => (
        <li key={story.slug}>
          <NamedStoryLink href={story.href} name={story.title} />
        </li>
      ))}
    </ul>
  );
}
