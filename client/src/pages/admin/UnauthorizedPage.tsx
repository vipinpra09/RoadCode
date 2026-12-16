import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';

export function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4 dark:bg-[#060A14]">
      <Card className="w-full max-w-md border-slate-200 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
        <CardContent className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-navy-900 dark:text-white">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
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
