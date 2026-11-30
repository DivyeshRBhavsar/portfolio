import { getCurrentRepo, getShowcaseRepos, type Repo } from '@/lib/github';
import { getStories, storiesByRepoId } from '@/lib/stories';
import { SITE_PATHS } from './config';
import type { Retrieved } from './search';

/**
 * What Divyesh is building right now, live from GitHub, for questions like "What's the
 * latest project he's working on?". The knowledge base can't hold this (it changes with
 * every push), so it's added to the context at answer time: the home page's "Currently
 * working on" repo, plus the most recently pushed showcase repo if that's a different
 * one (usually this site). Uses the same hourly-cached GitHub request as the badge.
 * null when the question isn't about recent work or GitHub is unavailable.
 */

const RECENT = /\b(recent(ly)?|latest|newest|current(ly)?|right now|these days|lately|now|working on|building)\b/i;

export const isAboutRecentWork = (message: string) => RECENT.test(message);

function daysAgo(iso: string, now: Date): string {
  const days = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000));
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

export async function currentWorkPassage(message: string, now = new Date()): Promise<Retrieved | null> {
  if (!isAboutRecentWork(message)) return null;
  try {
    const current = await getCurrentRepo();
    if (!current) return null;
    const repos = await getShowcaseRepos();
    const latest = [...repos].sort((a, b) => new Date(b.pushedAt).getTime() - new Date(a.pushedAt).getTime())[0];
    const picked = [repos.find((r) => r.id === current.id), latest && latest.id !== current.id ? latest : undefined].filter(
      (r): r is Repo => !!r
    );
    if (!picked.length) return null;
    const stories = await storiesByRepoId(getStories(), picked, { offline: true });

    const describe = (repo: Repo) => {
      const story = stories[repo.id];
      const name = story ? `"${story.title}" (GitHub repo ${repo.name})` : `the GitHub repo ${repo.name}`;
      const about = story?.hook ?? repo.description ?? '';
      return `${name}, last updated ${daysAgo(repo.pushedAt, now)}${about ? `: ${about}` : ''}.`;
    };
    const [first, second] = picked;
    const lines = [
      `The project Divyesh is currently working on (shown as "Currently working on" on the home page) is ${describe(first)}`,
      ...(second ? [`He has also been building ${describe(second)}`] : []),
    ];
    const story = stories[first.id];
    return {
      id: 'live:current-work',
      title: story?.title ?? first.name,
      url: story ? SITE_PATHS.story(story.slug) : first.htmlUrl,
      section: 'What Divyesh is building right now (from his GitHub activity)',
      sourceType: story ? 'story' : 'life',
      text: `What Divyesh is building right now (from his GitHub activity)\n${lines.join('\n')}`,
      cosine: 1,
      keyword: 1,
      hybrid: 1,
    };
  } catch {
    return null;
  }
}
