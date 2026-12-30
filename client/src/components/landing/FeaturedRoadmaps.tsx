import { useQuery } from '@tanstack/react-query';
import { publicContentQueryOptions } from '../../lib/queryClient';
import { ArrowUpRight, Code2, GitBranch, Server } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { DIFFICULTY_LABELS } from '../../lib/utils';
import { publicRoadmapPath } from '../roadmaps/DiscoveryRoadmapCard';
import type { RoadmapListItem } from '../roadmaps/RoadmapCard';
import { useNearViewport } from './useNearViewport';

const picks = [
  {
    title: 'DSA Pattern',
    icon: GitBranch,
    description:
      'Build up from language fundamentals to patterns like sliding windows, trees, and dynamic programming.',
  },
  { title: 'Frontend Web Engineering', icon: Code2 },
  { title: 'Backend Software Engineering', icon: Server },
];

export function FeaturedRoadmaps() {
  const { ref, nearby } = useNearViewport<HTMLElement>();

  const catalog = useQuery({
    ...publicContentQueryOptions,
    queryKey: ['landing-public-roadmaps'],
    queryFn: ({ signal }) =>
      apiRequest<{ items: RoadmapListItem[] }>('/roadmaps/public?limit=24', { signal }),
    enabled: nearby,
    retry: false,
  });

  const items = catalog.data?.items ?? [];
  const featured = picks.flatMap(({ title, icon, description }) => {
    const item = items.find((roadmap) => roadmap.title === title);
    return item ? [{ item, icon, description: item.description || description }] : [];
  });
  const alternative = items.filter((item) => !featured.some((pick) => pick.item.id === item.id));
  const roadmaps = [
    ...featured,
    ...alternative.slice(0, picks.length - featured.length).map((item) => ({
      item,
      icon: GitBranch,
      description: item.description,
    })),
  ];

  return (
    <section
      ref={ref}
      id="roadmaps"
      aria-labelledby="rc-roadmaps-heading"
      className="rc-home-section rc-home-reveal"
    >
      <div className="rc-home-wrap">
        <div className="rc-home-section-heading rc-home-heading-row">
          <div>
            <h2 id="rc-roadmaps-heading">Find your next roadmap.</h2>
            <p>Start with one of these paths or browse the full public library.</p>
          </div>
          <Link to="/explore" className="rc-home-text-link">
            All roadmaps <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
        {roadmaps.length > 0 ? (
          <ul className="rc-home-roadmaps">
            {roadmaps.map(({ item, icon: Icon, description }) => (
              <li key={item.id}>
                <Link to={publicRoadmapPath(item.id)} className="rc-home-roadmap">
                  <div className="rc-home-roadmap-top">
                    <span className="rc-home-step-icon">
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <ArrowUpRight size={19} aria-hidden="true" />
                  </div>
                  <span className="rc-home-roadmap-level">
                    {DIFFICULTY_LABELS[item.difficulty] ?? item.difficulty}
                  </span>
                  <h3>{item.title}</h3>
                  {description && <p>{description}</p>}
                </Link>
              </li>
            ))}
          </ul>
        ) : catalog.isPending ? (
          <div
            className="rc-home-roadmaps"
            role={nearby ? 'status' : undefined}
            aria-label={nearby ? 'Loading featured roadmaps' : undefined}
          >
            {picks.map(({ title }) => (
              <div
                key={title}
                aria-hidden="true"
                className="rc-home-roadmap rc-home-roadmap-placeholder"
              />
            ))}
          </div>
        ) : (
          <p className="rc-home-catalog-note">
            {catalog.isError
              ? 'Featured roadmaps are temporarily unavailable.'
              : 'There are no public roadmaps to feature yet.'}
          </p>
        )}
      </div>
    </section>
  );
}
