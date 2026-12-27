import { ArrowLeft, Shield, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BambooRunGame } from '../components/bamboo-run';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';

export function BambooRunPage({ standalone = false }: { standalone?: boolean }) {
  return (
    <div className={standalone ? 'mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8' : 'space-y-6'}>
      <SeoHead
        title="Bamboo Run · RoadCode Study Break Game"
        description="Take a quick study break with Bamboo Run — RoadCode’s built-in 3D endless runner game."
        canonicalPath="/bamboo-run"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Bamboo Run
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Take a quick study break — outrun the panda through Roadcode&apos;s bamboo jungle.
          </p>
        </div>
        {standalone && (
          <Link to="/">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to Home
            </Button>
          </Link>
        )}
      </div>

      <BambooRunGame />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="border-slate-200/90 dark:border-slate-800/80">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-[#9AC6A4]">
              Controls
            </p>
            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
              <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800">
                ←/→
              </kbd>{' '}
              or{' '}
              <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800">
                A/D
              </kbd>{' '}
              switch lanes,{' '}
              <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800">
                ↑/Space
              </kbd>{' '}
              jump,{' '}
              <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800">
                ↓/S
              </kbd>{' '}
              slide. Swipe on mobile.
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 dark:border-slate-800/80">
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Obstacles &amp; Bonus
            </p>
            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
              Jump over fallen bamboo logs, slide under overhead amber gates, dodge mossy boulders, and grab golden scrolls for up to a 5x multiplier.
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 dark:border-slate-800/80">
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-[#9AC6A4]">
              <Shield className="size-3.5" aria-hidden="true" />
              Panda Chase
            </p>
            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
              Stumbling lets the panda close the gap! Run cleanly to regain your lead or grab a leaf shield to block one hit.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
