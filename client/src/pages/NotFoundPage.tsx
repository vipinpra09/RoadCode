import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--rc-bg)] px-4 text-center">
      <SeoHead
        title="Page Not Found · RoadCode"
        description="The requested page could not be found on RoadCode."
        noindex
      />
      <RoadcodeLogo className="mb-8" />
      <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[var(--rc-wash)] text-[var(--rc-primary)]">
        <Compass className="h-8 w-8" />
      </div>
      <h1 className="mt-6 font-display text-4xl font-extrabold text-[var(--rc-text)]">
        404 — Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm text-[var(--rc-text-secondary)]">
        The roadmap or workspace you&apos;re looking for doesn&apos;t exist or may have been
        moved.
      </p>
      <div className="mt-7 flex gap-3">
        <Link to="/dashboard">
          <Button variant="gradient">
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Button>
        </Link>
        <Link to="/">
          <Button variant="outline">Home</Button>
        </Link>
      </div>
    </main>
  );
}
