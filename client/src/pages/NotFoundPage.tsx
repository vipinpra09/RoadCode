import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 text-center dark:bg-[#060A14]">
      <SeoHead
        title="Page Not Found · RoadCode"
        description="The requested page could not be found on RoadCode."
        noindex
      />
      <RoadcodeLogo className="mb-8" />
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
        <Compass className="h-8 w-8" />
      </div>
      <h1 className="mt-6 font-display text-4xl font-extrabold text-navy-900">
        404 — Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm text-slate-600">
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
