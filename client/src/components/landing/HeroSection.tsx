import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Brain, Lock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/button';

export function HeroSection({ isAuthenticated }: { isAuthenticated: boolean }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section className="relative overflow-hidden border-b border-[var(--rc-border)] bg-[var(--rc-bg)] py-16 sm:py-24 lg:py-28">
      {/* Crisp 1px Architectural Blueprint Grid */}
      <div className="pointer-events-none absolute inset-0 roadcode-studio-grid opacity-100" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* Left Column: High-Contrast Swiss Editorial */}
        <motion.div
          className="lg:col-span-6"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
          <h1 className="font-display text-[2.35rem] font-extrabold leading-[1.06] tracking-[-0.035em] text-[var(--rc-text)] sm:text-5xl lg:text-[3.75rem] xl:text-[4rem]">
            Turn ambitious goals into mapped mastery.
          </h1>

          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[var(--rc-text-secondary)] sm:text-[17px]">
            Build structured learning roadmaps, run focused study sessions, and track real
            progress with server-side Gemini AI—without email, OTP, or social sign-in friction.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button
                size="lg"
                className="h-12 rounded-[6px] bg-[var(--rc-primary)] px-7 text-[15px] font-semibold text-white shadow-none transition-colors hover:bg-[var(--rc-primary-hover)]"
              >
                {isAuthenticated ? 'Open Workspace' : 'Start Learning Free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <a href="#features">
              <Button
                variant="outline"
                size="lg"
                className="h-12 rounded-[6px] border-[var(--rc-text)] bg-[var(--rc-surface)] px-6 text-[15px] font-semibold text-[var(--rc-text)] hover:bg-[var(--rc-bg-secondary)] dark:border-[var(--rc-border)]"
              >
                Explore Features
              </Button>
            </a>
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-[var(--rc-border)] pt-6 text-xs font-medium text-[var(--rc-text-muted)]">
            <span className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
              Username + Password only
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--rc-ai)]" aria-hidden="true" />
              Argon2id &amp; isolated workspaces
            </span>
            <span className="flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5 text-[var(--rc-cyan)]" aria-hidden="true" />
              Structured Gemini AI
            </span>
          </div>
        </motion.div>

        {/* Right Column: High-Resolution Interactive Roadmap Preview */}
        <motion.div
          className="lg:col-span-6"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: 'easeOut' }}
        >
          <div className="overflow-hidden rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-2 shadow-elevated">
            <img
              src="/images/hero-roadmap-preview.png"
              alt="RoadCode interactive visual roadmap flowchart showing phases, topics, and subtopics"
              loading="eager"
              decoding="async"
              className="h-auto w-full rounded-xl object-cover"
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
