import { ArrowLeft, Shield, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SimpleAnalyticsFooter } from '../components/analytics/SimpleAnalyticsBadge';
import { BambooRunGame } from '../components/bamboo-run';
import { SeoHead } from '../components/seo/SeoHead';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';

export function BambooRunPage({ standalone = false }: { standalone?: boolean }) {
  const { user, loading } = useAuth();
  return (
    <div className={standalone ? 'mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8' : 'space-y-6'}>
      <SeoHead
        title="Bamboo Run · RoadCode Study Break Game"
        description="Take a quick study break with Bamboo Run — RoadCode’s built-in 3D endless runner game."
        canonicalPath="/bamboo-run"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--rc-text)]">
            Bamboo Run
          </h2>
          <p className="text-sm text-[var(--rc-text-secondary)]">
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

      {!loading && <BambooRunGame key={user?.id ?? 'guest'} accountId={user?.id} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--rc-primary)]">
              Controls
            </p>
            <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
              <kbd className="rounded border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-1.5 py-0.5 font-mono text-xs text-[var(--rc-text)]">
                ←/→
              </kbd>{' '}
              or{' '}
              <kbd className="rounded border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-1.5 py-0.5 font-mono text-xs text-[var(--rc-text)]">
                A/D
              </kbd>{' '}
              switch lanes,{' '}
              <kbd className="rounded border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-1.5 py-0.5 font-mono text-xs text-[var(--rc-text)]">
                ↑/Space
              </kbd>{' '}
              jump,{' '}
              <kbd className="rounded border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-1.5 py-0.5 font-mono text-xs text-[var(--rc-text)]">
                ↓/S
              </kbd>{' '}
              slide. Swipe on mobile.
            </p>
          </CardContent>
        </Card>

        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--rc-warning-text)]">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Obstacles &amp; Bonus
            </p>
            <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
              Jump over fallen bamboo logs, slide under overhead amber gates, dodge mossy boulders, and grab golden scrolls for up to a 5x multiplier.
            </p>
          </CardContent>
        </Card>

        <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--rc-primary)]">
              <Shield className="size-3.5" aria-hidden="true" />
              Panda Chase
            </p>
            <p className="mt-1.5 text-sm text-[var(--rc-text-secondary)]">
              Stumbling lets the panda close the gap! Run cleanly to regain your lead or grab a leaf shield to block one hit.
            </p>
          </CardContent>
        </Card>
      </div>
      {standalone && <SimpleAnalyticsFooter className="mt-6 bg-transparent px-0 sm:px-0 lg:px-0" />}
    </div>
  );
}
