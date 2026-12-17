export interface UpcomingPlanConfig {
  id: 'lite' | 'pro';
  name: string;
  priceInr: number;
  billingCycle: string;
  audience: string;
  summary: string;
  statusLabel: string;
  ctaLabel: string;
  highlighted?: boolean;
  features: string[];
}

export const UPCOMING_PLANS_NOTICE =
  'Paid plans are not active yet and will be available in a future update. Everyone can continue using Zuno’s Free plan as usual.';

export const UPCOMING_PLANS: UpcomingPlanConfig[] = [
  {
    id: 'lite',
    name: 'Lite',
    priceInr: 99,
    billingCycle: 'month',
    audience: 'Built for regular students',
    summary:
      'Extra AI study support, deeper analytics, and room for more active learning tracks.',
    statusLabel: 'COMING SOON',
    ctaLabel: 'Coming Soon',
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
    priceInr: 249,
    billingCycle: 'month',
    audience: 'Built for intensive learners',
    summary:
      'Full AI mentorship, personalized paths, exports, and priority access for deep mastery.',
    statusLabel: 'COMING SOON',
    ctaLabel: 'Coming Soon',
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
