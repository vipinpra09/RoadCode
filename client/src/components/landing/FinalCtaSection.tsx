import { ArrowRight, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/button';

export function FinalCtaSection({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="bg-white px-4 pb-20 pt-4 sm:px-6 lg:px-8 dark:bg-[#080D1A]"
    >
      <div className="mlh-navy-panel relative mx-auto max-w-7xl overflow-hidden rounded-2xl border border-[#12325B] px-6 py-14 text-center text-white shadow-elevated sm:px-12 sm:py-20">
        <div className="relative mx-auto max-w-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/15 text-blue-300">
            <Target className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2
            id="final-cta-heading"
            className="mt-6 font-condensed text-4xl font-extrabold uppercase tracking-[0.01em] text-white sm:text-5xl"
          >
            Ready to build your learning operating system?
          </h2>
          <p className="mx-auto mt-4 max-w-xl font-mono text-[14px] leading-relaxed text-blue-100/80 sm:text-[15px]">
            Create an account in seconds with just a username and password — no email or phone
            number needed.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3.5">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button
                size="lg"
                className="h-12 rounded-[8px] !bg-white px-7 font-mono text-sm font-semibold !text-[#081C3A] shadow-none hover:!bg-blue-50"
              >
                {isAuthenticated ? 'Open Workspace' : 'Create Free Account'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
