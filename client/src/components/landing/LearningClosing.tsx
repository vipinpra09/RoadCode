import { PRIVACY_CONTACT } from '@roadcode/shared';
import { ArrowRight, ArrowUpRight, Sprout } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SimpleAnalyticsBadge } from '../analytics/SimpleAnalyticsBadge';
import { RoadcodeLogo } from '../layout/RoadcodeLogo';
import { useNearViewport } from './useNearViewport';

export function GardenShowcase() {
  const { ref, nearby } = useNearViewport<HTMLElement>();
  return (
    <section
      id="whats-new"
      className="rc-home-wrap rc-home-garden-wrap rc-home-reveal"
      aria-labelledby="rc-garden-heading"
    >
      <div id="garden" className="rc-home-garden" tabIndex={-1}>
        <div className="rc-home-garden-copy">
          <p className="rc-home-garden-label">
            <Sprout size={18} aria-hidden="true" /> RoadCode Garden
          </p>
          <h2 id="rc-garden-heading">Take the scenic route.</h2>
          <p>
            Take a study break with Zuno, RoadCode’s panda. Explore a 3D world of bamboo groves,
            waterfalls, and trails together.
          </p>
          <Link className="rc-home-button" to="/garden">
            Enter the Garden <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <figure ref={ref}>
          {nearby && (
            <img
              src="/images/landing/garden-1048.webp"
              srcSet="/images/landing/garden-520.webp 520w, /images/landing/garden-1048.webp 1048w"
              sizes="(max-width: 720px) calc(100vw - 40px), 56vw"
              width={1048}
              height={588}
              loading="lazy"
              decoding="async"
              alt="Zuno the panda beside the player near a fountain and bamboo grove in RoadCode Garden"
            />
          )}
          <figcaption>Grand Flower Valley</figcaption>
        </figure>
      </div>
    </section>
  );
}

export function LearningFinalCta({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="rc-home-close rc-home-reveal" aria-labelledby="rc-close-heading">
      <div className="rc-home-wrap">
        <h2 id="rc-close-heading">Make your next topic count.</h2>
        <p>Choose a roadmap today and build at your own pace.</p>
        <div className="rc-home-actions">
          <Link className="rc-home-button rc-home-primary" to="/explore">
            Explore roadmaps <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link
            className="rc-home-button rc-home-outline"
            to={signedIn ? '/dashboard' : '/register'}
          >
            {signedIn ? 'Go to dashboard' : 'Create an account'}{' '}
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

const footerLinks = [
  {
    label: 'Learn',
    links: [
      { label: 'Roadmaps', to: '/explore' },
      { label: 'DSA visualizer', to: '/dsa-visualizer' },
      { label: 'Study material', to: '/study-material' },
      { label: 'Company packs', to: '/company-packs' },
    ],
  },
  {
    label: 'Discover',
    links: [
      { label: 'RoadCode Garden', to: '/garden' },
      { label: 'Bamboo Run', to: '/bamboo-run' },
      { label: 'Tech jobs', to: '/jobs' },
      { label: 'Plans', to: '/#plans' },
    ],
  },
  {
    label: 'Help',
    links: [
      { label: 'Documentation', to: '/docs' },
      { label: 'FAQ', to: '/#faq' },
      { label: 'Privacy Notice', to: '/privacy' },
    ],
  },
];

export function LearningFooter() {
  return (
    <footer className="rc-home-footer">
      <div className="rc-home-wrap rc-home-footer-inner">
        <div>
          <Link to="/" className="rc-home-brand" aria-label="RoadCode home">
            <RoadcodeLogo compact />
            <span>RoadCode</span>
          </Link>
          <p>Interactive roadmaps and study tools for developers.</p>
          <SimpleAnalyticsBadge className="mt-4" />
        </div>
        <nav aria-label="Footer">
          {footerLinks.map(({ label, links }) => (
            <div key={label}>
              <h2>{label}</h2>
              <ul>
                {links.map(({ label: linkLabel, to }) => (
                  <li key={to}>
                    <Link to={to}>{linkLabel}</Link>
                  </li>
                ))}
                {label === 'Help' && (
                  <li>
                    <a href={`mailto:${PRIVACY_CONTACT.email}`}>Contact support</a>
                  </li>
                )}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
