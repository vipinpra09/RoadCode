import { ChevronDown } from 'lucide-react';
import { UPCOMING_PLANS_NOTICE } from '../../config/plans';

export const FAQS = [
  {
    q: 'How do I sign in to RoadCode?',
    a: 'Verify your email with a one-time code and password, or continue with Google or GitHub through Clerk, then choose your RoadCode username.',
  },
  {
    q: 'How do I regain access to my RoadCode account?',
    a: 'Use Forgot password on the sign-in page to receive a reset code by email, sign in with a one-time email code, or use the same Google or GitHub account you joined with.',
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
  return (
    <section
      id="faq"
      aria-labelledby="rc-faq-heading"
      className="rc-home-section rc-home-reveal"
      tabIndex={-1}
    >
      <div className="rc-home-wrap rc-home-faq">
        <div className="rc-home-section-heading">
          <h2 id="rc-faq-heading">A few common questions.</h2>
        </div>
        <div>
          {FAQS.map(({ q, a }, index) => (
            <details key={q} id={index === 2 ? 'zuno-ai' : undefined}>
              <summary>
                {q}
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <p>{a}</p>
            </details>
          ))}
          <details id="plans">
            <summary>
              What are the upcoming plans?
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            <p>{UPCOMING_PLANS_NOTICE}</p>
          </details>
        </div>
      </div>
    </section>
  );
}
