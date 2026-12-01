'use client';

import { useState } from 'react';
import TerminalHero from '@/components/TerminalHero';
import LuffyHead from '@/components/character/LuffyHead';
import { formatRange, type Job, type JobKind, type SideWork } from '@/lib/lifeStoryTypes';
import {
  homeDidLabel,
  homeExperienceViewLabel,
  homeExperienceViews,
  homeKindLabels,
  homeLearnedLabel,
  homeSideWorkBadge,
  homeWhyLabel,
} from '@/components/character/luffyLines';
import StoryLinks, { NamedPostLink } from './StoryLinks';
import type { Tables } from './sqlEngine';

/** Kind colours: the existing topic colours (dots and stripes only; the label is text). */
export const KIND_COLOR: Record<JobKind, string> = {
  data: 'rgb(var(--c-topic-data-engineering))',
  software: 'rgb(var(--c-topic-web-development))',
};

export function KindTag({ kind }: { kind: JobKind }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 px-2 py-0.5 text-xs font-medium text-ink">
      <span aria-hidden="true" className="h-2 w-2 rounded-full ring-1 ring-ink/30" style={{ backgroundColor: KIND_COLOR[kind] }} />
      {homeKindLabels[kind]}
    </span>
  );
}

/** A static speech bubble beside Luffy's head (the chapter header's style, without typing). */
function LuffyNote({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex items-start gap-3 ${className}`}>
      <LuffyHead talking={false} className="h-11 w-11 shrink-0" />
      <p className="min-w-0 max-w-xl rounded-2xl rounded-tl-sm border-2 border-ink bg-surface px-4 py-2.5 text-sm text-ink shadow-sticker sm:text-base">
        {children}
      </p>
    </div>
  );
}

/** Side work after the timeline: lighter cards, a badge and the "when" text instead of dates. */
function SideWorkSection({ sideWork }: { sideWork: SideWork }) {
  return (
    <section aria-labelledby="side-work-title" className="mt-10">
      <h3 id="side-work-title" className="font-display text-xl font-semibold text-ink">
        {sideWork.title}
      </h3>
      <LuffyNote className="mt-3">{sideWork.luffy}</LuffyNote>
      <ul className="mt-5 space-y-4">
        {sideWork.items.map((item) => (
          <li key={`${item.role}-${item.company}`} className="rounded-xl border-2 border-dashed border-ink/20 p-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center rounded-full border border-ink/20 px-2 py-0.5 text-xs font-medium text-ink">
                {homeSideWorkBadge}
              </span>
              {item.when && <span className="text-xs text-ink-muted">{item.when}</span>}
            </div>
            <h4 className="mt-2 font-display text-base font-semibold text-ink">{item.role}</h4>
            <p className="text-sm text-ink">
              {item.company}
              {item.place && <span className="text-ink-muted"> · {item.place}</span>}
            </p>
            {(item.did || item.why || item.learned) && (
              <dl className="mt-3 space-y-2 text-sm">
                {item.did && (
                  <div>
                    <dt className="font-medium text-ink">{homeDidLabel}</dt>
                    <dd className="text-ink-muted">{item.did}</dd>
                  </div>
                )}
                {item.why && (
                  <div>
                    <dt className="font-medium text-ink">{homeWhyLabel}</dt>
                    <dd className="text-ink-muted">{item.why}</dd>
                  </div>
                )}
                {item.learned && (
                  <div>
                    <dt className="font-medium text-ink">{homeLearnedLabel}</dt>
                    <dd className="text-ink-muted">{item.learned}</dd>
                  </div>
                )}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Chapter 2: an optional note (work with no public code), then [Timeline] [Query my
 * experience]. The timeline is an ordered list of job cards, newest first, followed by
 * any side work; the query view is the SQL terminal over the jobs.
 */
export default function ExperienceChapter({
  jobs,
  tables,
  workNote,
  sideWork,
}: {
  jobs: Job[];
  tables: Tables;
  workNote?: string;
  sideWork?: SideWork;
}) {
  const [view, setView] = useState<'timeline' | 'query'>('timeline');

  return (
    <div>
      {workNote && <LuffyNote className="mb-8">{workNote}</LuffyNote>}
      <div role="group" aria-label={homeExperienceViewLabel} className="mb-8 inline-flex rounded-full border-2 border-ink bg-surface p-1">
        {(['timeline', 'query'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={`min-h-10 rounded-full px-4 text-sm font-medium transition-colors ${
              view === v ? 'bg-ink text-cream' : 'text-ink hover:bg-ink/10'
            }`}
          >
            {homeExperienceViews[v]}
          </button>
        ))}
      </div>

      {view === 'timeline' ? (
        <ol className="space-y-5">
          {jobs.map((job) => {
            const dates = formatRange(job.start, job.end);
            return (
              <li
                key={`${job.role}-${job.company}`}
                className="relative overflow-hidden rounded-xl border-2 border-ink/10 bg-surface p-5 pl-6"
              >
                <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: KIND_COLOR[job.kind] }} />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <KindTag kind={job.kind} />
                  {dates && <span className="font-mono text-xs text-ink-muted">{dates}</span>}
                </div>
                <h3 className="mt-2 font-display text-lg font-semibold text-ink">{job.role}</h3>
                <p className="text-ink">
                  {job.company}
                  {job.place && <span className="text-ink-muted"> · {job.place}</span>}
                </p>
                {(job.did || job.learned) && (
                  <dl className="mt-3 space-y-2 text-sm">
                    {job.did && (
                      <div>
                        <dt className="font-medium text-ink">{homeDidLabel}</dt>
                        <dd className="text-ink-muted">{job.did}</dd>
                      </div>
                    )}
                    {job.learned && (
                      <div>
                        <dt className="font-medium text-ink">{homeLearnedLabel}</dt>
                        <dd className="text-ink-muted">{job.learned}</dd>
                      </div>
                    )}
                  </dl>
                )}
                <StoryLinks stories={job.stories} className="mt-4" />
                {job.post && <NamedPostLink post={job.post} label={job.post.label} className="mt-2" />}
              </li>
            );
          })}
        </ol>
      ) : (
        <TerminalHero tables={tables} />
      )}
      {view === 'timeline' && sideWork && <SideWorkSection sideWork={sideWork} />}
    </div>
  );
}
