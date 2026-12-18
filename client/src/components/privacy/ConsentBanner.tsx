import { DPDP_NOTICE_VERSION } from '@roadcode/shared';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/button';

const STORAGE_KEY = `roadcode_dpdp_banner_${DPDP_NOTICE_VERSION}`;

export function ConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) setVisible(true);
    } catch {
      setVisible(false);
    }
  }, []);

  if (!visible) return null;

  const handleChoice = (choice: 'essential_only' | 'acknowledged') => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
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
      aria-label="DPDP Privacy & Cookie Notice"
      className="fixed bottom-3 left-3 right-3 z-50 mx-auto max-w-3xl rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)]/95 p-4 shadow-elevated backdrop-blur-xl sm:bottom-5 sm:left-4 sm:right-4 sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--rc-primary)]">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>DPDP Act 2023 — Privacy &amp; Cookie Notice</span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--rc-text-secondary)]">
            RoadCode uses only <strong className="text-[var(--rc-text)]">strictly necessary</strong>{' '}
            session and CSRF cookies for login security. We use{' '}
            <strong className="text-[var(--rc-text)]">
              zero advertising or behavioural tracking cookies
            </strong>
            . Read our bilingual{' '}
            <Link
              to="/privacy"
              className="font-semibold text-[var(--rc-primary)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              Section 5 Privacy Notice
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
            onClick={() => handleChoice('acknowledged')}
            className="min-h-[38px] rounded-[10px] border-[var(--rc-border)] text-[var(--rc-text)]"
          >
            Acknowledge
          </Button>
        </div>
      </div>
    </aside>
  );
}
