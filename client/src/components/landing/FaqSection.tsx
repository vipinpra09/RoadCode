import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../lib/utils';

const FAQS = [
  {
    q: 'Why does RoadCode only ask for a username and password?',
    a: 'RoadCode is built for distraction-free, privacy-respecting learning. No email address, phone number, OTP, or social OAuth account is required to create roadmaps or track your study progress.',
  },
  {
    q: 'How can I recover my account without an email address?',
    a: 'During registration, RoadCode generates a one-time recovery code that you can copy or download. Only its cryptographic hash is stored on the server. If you lose both your password and recovery code, account recovery cannot be guaranteed.',
  },
  {
    q: 'Does Zuno AI overwrite my custom roadmaps?',
    a: 'Never. Whether you generate a new roadmap or ask Zuno AI to improve an existing one, RoadCode displays an editable structured preview first and only saves changes after you confirm.',
  },
  {
    q: 'How is roadmap progress calculated?',
    a: 'Progress is always computed dynamically from your actual topic statuses (Completed Topics / Total Topics × 100) rather than an arbitrary editable number.',
  },
] as const;

export function FaqSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="border-t border-slate-200/80 bg-white py-16 sm:py-24 dark:border-slate-800/80 dark:bg-black"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="text-center">
          <h2
            id="faq-heading"
            className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white"
          >
            Frequently asked questions
          </h2>
        </div>

        <div className="mt-10 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            const panelId = `faq-panel-${idx}`;
            const buttonId = `faq-button-${idx}`;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm transition-colors dark:border-slate-800 dark:bg-[#0B0D12]"
              >
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 sm:px-6 sm:text-[15px] dark:text-white dark:hover:bg-white/[0.03]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-4 shrink-0 text-slate-400 transition-transform duration-200',
                      isOpen && 'rotate-180 text-blue-600 dark:text-blue-400',
                    )}
                  />
                </button>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="border-t border-slate-100 px-5 py-4 text-sm leading-relaxed text-slate-600 sm:px-6 dark:border-slate-800/80 dark:text-slate-400"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
