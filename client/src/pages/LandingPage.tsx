import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { FaqSection, FAQS } from '../components/landing/FaqSection';
import { FeaturedRoadmaps } from '../components/landing/FeaturedRoadmaps';
import { HeroSection } from '../components/landing/HeroSection';
import {
  GardenShowcase,
  LearningFinalCta,
  LearningFooter,
} from '../components/landing/LearningClosing';
import { LearningNavbar } from '../components/landing/LearningNavbar';
import { LearningJourney, LearningShowcase } from '../components/landing/LearningShowcase';
import { SeoHead } from '../components/seo/SeoHead';
import { useAuth } from '../hooks/useAuth';
import './landing.css';

export function LandingPage() {
  const { user } = useAuth();
  const { hash, key } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(hash.slice(1));
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView();
      if (target?.tabIndex === -1 || target instanceof HTMLDetailsElement) {
        const focusTarget =
          target instanceof HTMLDetailsElement ? target.querySelector('summary') : target;
        focusTarget?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, key]);

  return (
    <div className="rc-home">
      <SeoHead
        title="RoadCode — CS Roadmaps, Notes, DSA Visualizer & AI Planner"
        description="Structured CS roadmaps, DSA pattern visualizer, PDF notes, Excel sheets, company packs, tech jobs, and AI study planning."
        canonicalPath="/"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQS.map(({ q, a }) => ({
            '@type': 'Question',
            name: q,
            acceptedAnswer: { '@type': 'Answer', text: a },
          })),
        }}
      />
      <a href="#rc-home-main" className="rc-home-skip">
        Skip to content
      </a>
      <LearningNavbar signedIn={Boolean(user)} />
      <main id="rc-home-main" tabIndex={-1}>
        <HeroSection />
        <LearningJourney />
        <LearningShowcase signedIn={Boolean(user)} />
        <FeaturedRoadmaps />
        <GardenShowcase />
        <FaqSection />
        <LearningFinalCta signedIn={Boolean(user)} />
      </main>
      <LearningFooter />
    </div>
  );
}
