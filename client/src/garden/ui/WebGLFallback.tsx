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
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--rc-forest-deep)] p-6 text-center text-[#edf4ec]">
      <div className="max-w-md rounded-2xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-8 shadow-2xl">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-xl border border-[#5e4b2a] bg-[#2d2415] text-[#efd092]">
          <AlertTriangle className="size-7" />
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight !text-[#edf4ec]">
          3D View Unavailable
        </h1>
        <p className="mt-2 text-sm text-[var(--rc-forest-muted)]">
          {message || 'Your browser or device could not start WebGL for Roadcode Garden.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#bdeec6] px-4 py-2.5 text-sm font-semibold text-[#13291f] transition hover:bg-[#a4dcae]"
          >
            <RotateCcw className="size-4" />
            Retry
          </button>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--rc-forest-line)] bg-[#10251e] px-4 py-2.5 text-sm font-semibold text-[#edf4ec] transition hover:bg-[#1a3a2f]"
          >
            <ArrowLeft className="size-4" />
            Back to Roadcode
          </Link>
        </div>
      </div>
    </div>
  );
}
