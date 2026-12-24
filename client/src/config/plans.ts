interface UpcomingPlanConfig {
  id: 'lite' | 'pro';
  name: string;
  audience: string;
  summary: string;
  statusLabel: string;
  ctaLabel: string;
  highlighted?: boolean;
  features: string[];
}

export const UPCOMING_PLANS_NOTICE =
  'Free access is active for all learners today. Lite and Pro tiers are planned for a future release.';

export const UPCOMING_PLANS: UpcomingPlanConfig[] = [
  {
    id: 'lite',
    name: 'Lite',
    audience: 'Built for regular students',
    summary:
      'Extra AI study support, deeper analytics, and room for more active learning tracks.',
    statusLabel: 'PLANNED',
    ctaLabel: 'Planned for Future Release',
    highlighted: false,
    features: [
      'More AI requests',
      'More AI roadmap generations',
      'AI learning mentor',
      'Advanced learning analytics',
      'More active roadmaps',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'Built for intensive learners',
    summary:
      'Full AI mentorship, personalized paths, exports, and priority access for deep mastery.',
    statusLabel: 'PLANNED',
    ctaLabel: 'Planned for Future Release',
    highlighted: true,
    features: [
      'Everything included in Lite',
      'Advanced AI learning mentor',
      'Personalized learning paths',
      'Unlimited roadmaps (subject to fair use)',
      'Learning progress export',
      'Priority AI features',
      'Early access to upcoming features',
    ],
  },
];
