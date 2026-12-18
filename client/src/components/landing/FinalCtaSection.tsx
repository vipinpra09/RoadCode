import { ArrowRight, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/button';

export function FinalCtaSection({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="bg-[var(--rc-bg)] px-4 pb-20 pt-4 sm:px-6 lg:px-8"
    >
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl border border-[#263449] bg-[#080D1A] px-6 py-14 text-center text-white shadow-elevated sm:px-12 sm:py-20">
        {/* Blue Gradient & Subtle Cyan Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-64 w-96 -translate-x-1/2 rounded-full bg-[#3B82F6]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-1/4 h-56 w-72 rounded-full bg-[#22D3EE]/12 blur-3xl"
        />

        <div className="relative mx-auto max-w-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-500/30 bg-blue-500/15 text-[#22D3EE]">
            <Target className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2
            id="final-cta-heading"
            className="mt-6 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            Ready to build your learning operating system?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Create an account in seconds with just a username and password—no email or phone
            number needed.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3.5">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button
                size="lg"
                className="h-12 rounded-[12px] !bg-white px-7 text-[15px] font-semibold !text-[#0F172A] shadow-lg hover:!bg-slate-100"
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
