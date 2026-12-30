import { DPDP_NOTICE_VERSION } from '@roadcode/shared';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ANALYTICS_PREFERENCE_KEY } from '../../lib/analyticsPreference';
import { Button } from '../ui/button';

const ANALYTICS_SCRIPT_ID = 'roadcode-simple-analytics';
type AnalyticsChoice = 'essential_only' | 'analytics_allowed';

export function ConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [analyticsAllowed, setAnalyticsAllowed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ANALYTICS_PREFERENCE_KEY);
      const choice = saved ? JSON.parse(saved)?.choice : undefined;
      setAnalyticsAllowed(choice === 'analytics_allowed');
      setVisible(choice !== 'analytics_allowed' && choice !== 'essential_only');
    } catch {
      setVisible(true);
    }
  }, []);

  useEffect(() => {
    if (!analyticsAllowed || document.getElementById(ANALYTICS_SCRIPT_ID)) return;

    const script = document.createElement('script');
    script.id = ANALYTICS_SCRIPT_ID;
    script.async = true;
    script.src = 'https://scripts.simpleanalyticscdn.com/latest.js';
    script.dataset.hostname = 'roadcode.xyz';
    document.head.appendChild(script);
  }, [analyticsAllowed]);

  if (!visible) return null;

  const handleChoice = (choice: AnalyticsChoice) => {
    setAnalyticsAllowed(choice === 'analytics_allowed');
    try {
      localStorage.setItem(
        ANALYTICS_PREFERENCE_KEY,
        JSON.stringify({
          choice,
          noticeVersion: DPDP_NOTICE_VERSION,
          recordedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // ignore storage failure
    }
    setVisible(false);
  };

  return (
    <aside
      aria-label="Privacy & Cookie Notice"
      className="border-b border-[var(--rc-border)] bg-[var(--rc-surface)] px-4 py-2"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--rc-primary)]">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Privacy &amp; Cookies</span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--rc-text-secondary)]">
            RoadCode uses only <strong className="text-[var(--rc-text)]">essential</strong> cookies
            for sign-in security. You can also allow cookie-free pageview analytics from Simple
            Analytics. Read our bilingual{' '}
            <Link
              to="/privacy"
              className="font-semibold text-[var(--rc-primary)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              Privacy Notice
            </Link>
            .
          </p>
        </div>

        {/* Equal-weight buttons per DPDP Rule 8 (no dark patterns / interface interference) */}
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-nowrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleChoice('essential_only')}
            className="min-h-[38px] rounded-[10px] border-[var(--rc-border)] text-[var(--rc-text)]"
          >
            Essential Only
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleChoice('analytics_allowed')}
            className="min-h-[38px] rounded-[10px] border-[var(--rc-border)] text-[var(--rc-text)]"
          >
            Allow analytics
          </Button>
        </div>
      </div>
    </aside>
  );
}
