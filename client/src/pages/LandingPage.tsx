import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CoreFeaturesSection } from '../components/landing/CoreFeaturesSection';
import { FaqSection } from '../components/landing/FaqSection';
import { FinalCtaSection } from '../components/landing/FinalCtaSection';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorksSection } from '../components/landing/HowItWorksSection';
import { LandingFooter } from '../components/landing/LandingFooter';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { ProductShowcaseSection } from '../components/landing/ProductShowcaseSection';
import { WhyRoadcodeSection } from '../components/landing/WhyRoadcodeSection';
import { ZunoAiSection } from '../components/landing/ZunoAiSection';
import { UpcomingPlansSection } from '../components/plans/UpcomingPlansSection';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { SeoHead } from '../components/seo/SeoHead';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import type { RoadmapFull } from './RoadmapDetailPage';

export function LandingPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [showFeaturedChart, setShowFeaturedChart] = useState(false);

  const featuredCatalogQuery = useQuery({
    queryKey: ['public-dsa-roadmap-landing'],
    queryFn: () =>
      apiRequest<{ items: RoadmapListItem[] }>(
        '/roadmaps/public?category=Algorithms%20%26%20Theory&search=Data%20Structures&limit=5',
      ),
  });

  const featuredRoadmap =
    featuredCatalogQuery.data?.items?.find((r) =>
      r.title.toLowerCase().includes('data structures'),
    ) ||
    featuredCatalogQuery.data?.items?.[0] ||
    null;

  const featuredDetailQuery = useQuery({
    queryKey: ['public-roadmap-detail', featuredRoadmap?.id],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/public/${featuredRoadmap!.id}`),
    enabled: Boolean(featuredRoadmap?.id),
  });

  const isAuthenticated = Boolean(user);

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--rc-bg)] text-[var(--rc-text)]">
      <SeoHead
        title="RoadCode — CS Roadmaps, DS & COA Notes PDF, AI Study Planner"
        description="Free computer science roadmaps, Data Structures (DS) & COA PDF notes, visual learning paths, and AI study planning on RoadCode."
        canonicalPath="/"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'Why does RoadCode only ask for a username and password?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'RoadCode is built for distraction-free, privacy-respecting learning. No email address, phone number, OTP, or social OAuth account is required to create roadmaps or track your study progress.',
              },
            },
            {
              '@type': 'Question',
              name: 'How can I recover my account without an email address?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'During registration, RoadCode generates a one-time recovery code that you can copy or download. Only its cryptographic hash is stored on the server. If you lose both your password and recovery code, account recovery cannot be guaranteed.',
              },
            },
            {
              '@type': 'Question',
              name: 'Does Zuno AI overwrite my custom roadmaps?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Never. Whether you generate a new roadmap or ask Zuno AI to improve an existing one, RoadCode displays an editable structured preview first and only saves changes after you confirm.',
              },
            },
            {
              '@type': 'Question',
              name: 'How is roadmap progress calculated?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Progress is always computed dynamically from your actual topic statuses (Completed Topics / Total Topics × 100) rather than an arbitrary editable number.',
              },
            },
          ],
        }}
      />
      <LandingNavbar />

      <main>
        <HeroSection
          isAuthenticated={isAuthenticated}
          featuredRoadmap={featuredRoadmap}
          featuredDetail={featuredDetailQuery.data}
          featuredDetailLoading={featuredDetailQuery.isLoading}
          onToast={toast}
        />

        <ProductShowcaseSection
          isAuthenticated={isAuthenticated}
          featuredRoadmap={featuredRoadmap}
          featuredDetail={featuredDetailQuery.data}
          featuredDetailLoading={featuredDetailQuery.isLoading}
          showFeaturedChart={showFeaturedChart}
          onToggleFeaturedChart={() => setShowFeaturedChart((prev) => !prev)}
          onToast={toast}
        />

        <CoreFeaturesSection />

        <HowItWorksSection />

        <ZunoAiSection isAuthenticated={isAuthenticated} />

        <WhyRoadcodeSection />

        <UpcomingPlansSection id="plans" />

        <FaqSection />

        <FinalCtaSection isAuthenticated={isAuthenticated} />
      </main>

      <LandingFooter />
    </div>
  );
}
