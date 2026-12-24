import { ArrowRight, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/button';

export function FinalCtaSection({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="bg-white px-4 pb-20 pt-4 sm:px-6 lg:px-8 dark:bg-black"
    >
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1220] px-6 py-14 text-center text-white shadow-elevated sm:px-12 sm:py-20">
        <div className="relative mx-auto max-w-2xl">
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/15 text-blue-300">
            <Target className="size-5" aria-hidden="true" />
          </div>
          <h2
            id="final-cta-heading"
            className="mt-5 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
          >
            Ready to build your learning workspace?
          </h2>
          <p className="mx-auto mt-3.5 max-w-xl text-base leading-relaxed text-slate-300">
            Create an account in seconds with just a username and password — no email or phone
            number needed.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button
                size="lg"
                className="h-11 rounded-lg !bg-white px-6 text-sm font-semibold !text-slate-900 shadow-none hover:!bg-slate-100"
              >
                {isAuthenticated ? 'Open Workspace' : 'Create Free Account'}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
