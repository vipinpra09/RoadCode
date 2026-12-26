import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class GardenErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'WebGL initialization failed.' };
  }

  render() {
    if (this.state.hasError) {
      return <WebGLFallback message={this.state.message} />;
    }
    return this.props.children;
  }
}

export function WebGLFallback({ message }: { message?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-slate-950 via-emerald-950 to-slate-950 p-6 text-center text-white">
      <div className="max-w-md rounded-3xl border border-emerald-400/20 bg-slate-900/80 p-8 shadow-2xl backdrop-blur-xl">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300">
          <AlertTriangle className="size-7" />
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          3D View Unavailable
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          {message || 'Your browser or device could not start WebGL for Roadcode Garden.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <RotateCcw className="size-4" />
            Retry
          </button>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
          >
            <ArrowLeft className="size-4" />
            Back to Roadcode
          </Link>
        </div>
      </div>
    </div>
  );
}
