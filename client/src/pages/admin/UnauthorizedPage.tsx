import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';

export function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--rc-bg)] p-4">
      <Card className="w-full max-w-md border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-soft">
        <CardContent className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-[var(--rc-text)]">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-[var(--rc-text-secondary)]">
            Your account does not have administrator privileges (HTTP 403). Return to your learner
            workspace to continue studying.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/dashboard">
              <Button variant="primary">Go to Dashboard</Button>
            </Link>
            <Link to="/">
              <Button variant="outline">Home</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
