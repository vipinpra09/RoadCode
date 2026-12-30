import { PRIVACY_CONTACT } from '@roadcode/shared';
import { Link } from 'react-router-dom';
import { RoadcodeLogo } from '../layout/RoadcodeLogo';

export function LandingFooter() {
  return (
    <footer className="border-t border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link
              to="/"
              className="inline-block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              <RoadcodeLogo />
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--rc-text-secondary)]">
              Your journey. Your progress. Learn smarter. Build faster.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]">
                Platform
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs text-[var(--rc-text-secondary)]">
                <li>
                  <Link to="/#features" className="transition-colors hover:text-[var(--rc-text)]">
                    Features
                  </Link>
                </li>
                <li>
                  <Link to="/#how-it-works" className="transition-colors hover:text-[var(--rc-text)]">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link to="/#zuno-ai" className="transition-colors hover:text-[var(--rc-text)]">
                    Zuno AI
                  </Link>
                </li>
                <li>
                  <Link to="/#plans" className="transition-colors hover:text-[var(--rc-text)]">
                    Plans
                  </Link>
                </li>
                <li>
                  <Link to="/explore" className="transition-colors hover:text-[var(--rc-text)]">
                    Explore Roadmaps
                  </Link>
                </li>
                <li>
                  <Link to="/study-material" className="transition-colors hover:text-[var(--rc-text)]">
                    Study Material
                  </Link>
                </li>
                <li>
                  <Link to="/study-material/sheets" className="transition-colors hover:text-[var(--rc-text)]">
                    Excel Study Sheets
                  </Link>
                </li>
                <li>
                  <Link to="/company-packs" className="transition-colors hover:text-[var(--rc-text)]">
                    Company Packs
                  </Link>
                </li>
                <li>
                  <Link to="/jobs" className="transition-colors hover:text-[var(--rc-text)]">
                    Latest Tech Jobs
                  </Link>
                </li>
                <li>
                  <Link to="/garden" className="transition-colors hover:text-[var(--rc-text)]">
                    Roadcode Garden 2.0
                  </Link>
                </li>
                <li>
                  <Link to="/bamboo-run" className="transition-colors hover:text-[var(--rc-text)]">
                    Bamboo Run 3D
                  </Link>
                </li>
                <li>
                  <Link to="/study-material/ds" className="transition-colors hover:text-[var(--rc-text)]">
                    DS Study Material PDF
                  </Link>
                </li>
                <li>
                  <Link to="/study-material/coa" className="transition-colors hover:text-[var(--rc-text)]">
                    COA Notes PDF
                  </Link>
                </li>
                <li>
                  <a
                    href="/docs"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-[var(--rc-text)]"
                  >
                    Documentation
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]">
                Account
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs text-[var(--rc-text-secondary)]">
                <li>
                  <Link to="/login" className="transition-colors hover:text-[var(--rc-text)]">
                    Login
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="transition-colors hover:text-[var(--rc-text)]">
                    Register
                  </Link>
                </li>
                <li>
                  <Link to="/#faq" className="transition-colors hover:text-[var(--rc-text)]">
                    FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]">
                Support &amp; Legal
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs text-[var(--rc-text-secondary)]">
                <li>
                  <Link to="/privacy" className="transition-colors hover:text-[var(--rc-text)]">
                    Privacy Notice
                  </Link>
                </li>
                <li>
                  <a
                    href={`mailto:${PRIVACY_CONTACT.email}`}
                    className="transition-colors hover:text-[var(--rc-text)]"
                  >
                    Support: {PRIVACY_CONTACT.email}
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
