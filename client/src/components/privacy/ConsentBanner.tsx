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
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-elevated backdrop-blur-md dark:border-slate-700 dark:bg-[#0F172A]/95 sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
            <ShieldCheck className="h-4 w-4" />
            <span>DPDP Act 2023 — Privacy &amp; Cookie Notice</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            RoadCode uses only <strong>strictly necessary</strong> session and CSRF cookies for login
            security. We use <strong>zero advertising or behavioural tracking cookies</strong>. Read
            our bilingual{' '}
            <Link to="/privacy" className="font-semibold text-blue-600 underline dark:text-blue-400">
              Section 5 Privacy Notice
            </Link>
            .
          </p>
        </div>

        {/* Equal-weight buttons per DPDP Rule 8 (no dark patterns / interface interference) */}
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleChoice('essential_only')}
          >
            Essential Only
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleChoice('acknowledged')}
          >
            Acknowledge
          </Button>
        </div>
      </div>
    </aside>
  );
}
