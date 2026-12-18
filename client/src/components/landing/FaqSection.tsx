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
      className="border-t border-[var(--rc-border)] bg-[var(--rc-bg)] py-16 sm:py-24 lg:py-28"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="text-center">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--rc-primary)]">
            FAQ
          </span>
          <h2
            id="faq-heading"
            className="mt-2.5 font-display text-3xl font-bold tracking-tight text-[var(--rc-text)] sm:text-4xl"
          >
            Frequently Asked Questions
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
                className="overflow-hidden rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-2xs transition-colors"
              >
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex min-h-[56px] w-full items-center justify-between gap-4 px-6 py-4 text-left text-sm font-semibold text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-bg-secondary)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--rc-primary)] sm:text-[15px]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'h-4 w-4 shrink-0 text-[var(--rc-text-muted)] transition-transform duration-200',
                      isOpen && 'rotate-180 text-[var(--rc-primary)]',
                    )}
                  />
                </button>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="border-t border-[var(--rc-border)] px-6 py-4 text-sm leading-relaxed text-[var(--rc-text-secondary)]"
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
