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
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import type { RoadmapFull } from './RoadmapDetailPage';

export function LandingPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [showMlChart, setShowMlChart] = useState(false);

  const mlCatalogQuery = useQuery({
    queryKey: ['public-ml-roadmap-landing'],
    queryFn: () =>
      apiRequest<{ items: RoadmapListItem[] }>(
        '/roadmaps/public?category=Machine%20Learning&limit=1',
      ),
  });

  const mlRoadmap = mlCatalogQuery.data?.items?.[0] || null;

  const mlDetailQuery = useQuery({
    queryKey: ['public-roadmap-detail', mlRoadmap?.id],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/public/${mlRoadmap!.id}`),
    enabled: Boolean(mlRoadmap?.id),
  });

  const isAuthenticated = Boolean(user);

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--rc-bg)] text-[var(--rc-text)]">
      <LandingNavbar />

      <main>
        <HeroSection
          isAuthenticated={isAuthenticated}
          mlRoadmap={mlRoadmap}
          mlDetail={mlDetailQuery.data}
          mlDetailLoading={mlDetailQuery.isLoading}
          onToast={toast}
        />

        <ProductShowcaseSection
          isAuthenticated={isAuthenticated}
          mlRoadmap={mlRoadmap}
          mlDetail={mlDetailQuery.data}
          mlDetailLoading={mlDetailQuery.isLoading}
          showMlChart={showMlChart}
          onToggleMlChart={() => setShowMlChart((prev) => !prev)}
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
