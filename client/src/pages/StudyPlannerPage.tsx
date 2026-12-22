import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { cn, formatMinutes } from '../lib/utils';
import type { RoadmapFull } from './RoadmapDetailPage';

interface StudySessionRecord {
  id: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number;
  notes: string;
  completed: boolean;
  roadmap?: { id: string; title: string } | null;
  topic?: { id: string; title: string; status: string } | null;
}

interface StudyPlanRecord {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  notes: string;
  roadmap?: { id: string; title: string } | null;
  items: Array<{
    id: string;
    topicId: string | null;
    title: string;
    scheduledDate: string;
    plannedMinutes: number;
    completed: boolean;
    missed: boolean;
    notes: string;
  }>;
}

export function StudyPlannerPage() {
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const [selectedRoadmapId, setSelectedRoadmapId] = useState(searchParams.get('roadmapId') || '');
  const [selectedTopicId, setSelectedTopicId] = useState(searchParams.get('topicId') || '');
  const [sessionNotes, setSessionNotes] = useState('');
  const [manualMinutes, setManualMinutes] = useState(45);
  const [planDateEdits, setPlanDateEdits] = useState<
    Record<string, { startDate: string; endDate: string }>
  >({});

  // Live timer state synced with active backend StudySession
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [pomodoroMode, setPomodoroMode] = useState(false);
  const pomodoroNotifiedCycleRef = useRef(0);
  const [focusMode, setFocusMode] = useState(false);
  const [trackerTab, setTrackerTab] = useState<'timer' | 'manual'>('timer');
  const [ambientOn, setAmbientOn] = useState(false);
  const audioCtxRef = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);

  useEffect(() => {
    if (!ambientOn) {
      if (audioCtxRef.current) {
        audioCtxRef.current.ctx.close().catch(() => {});
        audioCtxRef.current = null;
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 2.5;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;

      const gain = ctx.createGain();
      gain.gain.value = 0.08;

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
      audioCtxRef.current = { ctx, gain };
    } catch {
      setAmbientOn(false);
    }
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.ctx.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [ambientOn]);

  // New study plan modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [planDate, setPlanDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [planItemTitle, setPlanItemTitle] = useState('');
  const [planMinutes, setPlanMinutes] = useState(60);

  const activeSessionQuery = useQuery({
    queryKey: ['study-sessions', 'active'],
    queryFn: () =>
      apiRequest<
        | (StudySessionRecord & {
            pausedAt: string | null;
            pausedSeconds: number;
            isPaused: boolean;
            elapsedSeconds: number;
          })
        | null
      >('/study-sessions/active'),
    refetchOnWindowFocus: true,
  });

  const activeSession = activeSessionQuery.data ?? null;
  const activeSessionId = activeSession?.id ?? null;
  const timerPaused = Boolean(activeSession?.isPaused);

  useEffect(() => {
    if (!activeSession) {
      setElapsedSeconds(0);
      pomodoroNotifiedCycleRef.current = 0;
      return;
    }

    const computeElapsed = () => {
      const startedMs = new Date(activeSession.startedAt).getTime();
      const pausedMs =
        (activeSession.pausedSeconds || 0) * 1000 +
        (activeSession.pausedAt
          ? Math.max(0, Date.now() - new Date(activeSession.pausedAt).getTime())
          : 0);
      return Math.max(0, Math.floor((Date.now() - startedMs - pausedMs) / 1000));
    };

    setElapsedSeconds(computeElapsed());
    if (activeSession.isPaused) return;

    const tick = () => {
      const secs = computeElapsed();
      setElapsedSeconds(secs);
      if (pomodoroMode) {
        const cycle = Math.floor(secs / (25 * 60));
        if (cycle > 0 && cycle > pomodoroNotifiedCycleRef.current) {
          pomodoroNotifiedCycleRef.current = cycle;
          toast({
            variant: 'success',
            title: 'Pomodoro 25-minute block complete!',
            description: 'Take a 5-minute break to recharge before your next block.',
          });
        }
      }
    };

    const id = setInterval(tick, 500);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        tick();
        queryClient.invalidateQueries({ queryKey: ['study-sessions', 'active'] });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [activeSession, pomodoroMode, toast]);

  const roadmapsQuery = useQuery({
    queryKey: ['roadmaps', 'mine'],
    queryFn: () => apiRequest<{ items: RoadmapListItem[] }>('/roadmaps?scope=mine&limit=50'),
  });

  const selectedRoadmapQuery = useQuery({
    queryKey: ['roadmap', selectedRoadmapId],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/${selectedRoadmapId}`),
    enabled: Boolean(selectedRoadmapId),
  });

  const sessionsQuery = useQuery({
    queryKey: ['study-sessions'],
    queryFn: () => apiRequest<StudySessionRecord[]>('/study-sessions?limit=30'),
  });

  const plansQuery = useQuery({
    queryKey: ['study-plans'],
    queryFn: () => apiRequest<StudyPlanRecord[]>('/study-plans'),
  });

  const startLiveMutation = useMutation({
    mutationFn: () =>
      apiRequest<StudySessionRecord>('/study-sessions', {
        method: 'POST',
        body: JSON.stringify({
          roadmapId: selectedRoadmapId || null,
          topicId: selectedTopicId || null,
          startedAt: new Date().toISOString(),
          completed: false,
          notes: sessionNotes,
        }),
      }),
    onSuccess: () => {
      setElapsedSeconds(0);
      pomodoroNotifiedCycleRef.current = 0;
      toast({ variant: 'success', title: 'Study session started' });
      queryClient.invalidateQueries({ queryKey: ['study-sessions'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not start session',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    },
  });

  const pauseResumeMutation = useMutation({
    mutationFn: (action: 'pause' | 'resume') => {
      if (!activeSessionId) throw new Error('No active session');
      return apiRequest(`/study-sessions/${activeSessionId}/${action}`, {
        method: 'PATCH',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['study-sessions', 'active'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not update timer',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const discardLiveMutation = useMutation({
    mutationFn: () => {
      if (!activeSessionId) throw new Error('No active session');
      return apiRequest(`/study-sessions/${activeSessionId}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      setElapsedSeconds(0);
      toast({ title: 'Active session discarded' });
      queryClient.invalidateQueries({ queryKey: ['study-sessions'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not discard session',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const finishLiveMutation = useMutation({
    mutationFn: (markTopicCompleted: boolean) => {
      if (!activeSessionId) throw new Error('No active session');
      return apiRequest(`/study-sessions/${activeSessionId}/complete`, {
        method: 'PATCH',
        body: JSON.stringify({
          endedAt: new Date().toISOString(),
          notes: sessionNotes,
          markTopicCompleted,
        }),
      });
    },
    onSuccess: () => {
      setElapsedSeconds(0);
      setSessionNotes('');
      toast({ variant: 'success', title: 'Study session saved!' });
      queryClient.invalidateQueries({ queryKey: ['study-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['roadmap'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save study session',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const logManualMutation = useMutation({
    mutationFn: () =>
      apiRequest('/study-sessions', {
        method: 'POST',
        body: JSON.stringify({
          roadmapId: selectedRoadmapId || null,
          topicId: selectedTopicId || null,
          durationMinutes: manualMinutes,
          notes: sessionNotes,
          completed: true,
        }),
      }),
    onSuccess: () => {
      setSessionNotes('');
      toast({ variant: 'success', title: 'Study session logged' });
      queryClient.invalidateQueries({ queryKey: ['study-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['roadmap'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not log study session',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const createPlanMutation = useMutation({
    mutationFn: () => {
      const startDateObj = new Date(`${planDate}T09:00:00`);
      const endDateObj = new Date(`${planDate}T09:00:00`);
      endDateObj.setDate(endDateObj.getDate() + 7);
      const startIso = startDateObj.toISOString();
      return apiRequest('/study-plans', {
        method: 'POST',
        body: JSON.stringify({
          title: planTitle,
          roadmapId: selectedRoadmapId || null,
          startDate: startIso,
          endDate: endDateObj.toISOString(),
          items: [
            {
              topicId: selectedTopicId || null,
              title: planItemTitle,
              scheduledDate: startIso,
              plannedMinutes: planMinutes,
            },
          ],
        }),
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Study plan created' });
      setPlanModalOpen(false);
      setPlanTitle('');
      setPlanItemTitle('');
      queryClient.invalidateQueries({ queryKey: ['study-plans'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not create study plan',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const updatePlanItemMutation = useMutation({
    mutationFn: ({ planId, payload }: { planId: string; payload: Record<string, unknown> }) =>
      apiRequest<StudyPlanRecord>(`/study-plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onMutate: async ({ planId, payload }) => {
      await queryClient.cancelQueries({ queryKey: ['study-plans'] });
      const previous = queryClient.getQueryData<StudyPlanRecord[]>(['study-plans']);
      if (previous) {
        queryClient.setQueryData<StudyPlanRecord[]>(
          ['study-plans'],
          previous.map((plan) => {
            if (plan.id !== planId) return plan;
            const nextItems = plan.items.map((item) => {
              if (payload.toggleItemId === item.id) {
                const nextCompleted =
                  typeof payload.toggleCompleted === 'boolean'
                    ? payload.toggleCompleted
                    : !item.completed;
                return {
                  ...item,
                  completed: nextCompleted,
                  missed: nextCompleted ? false : item.missed,
                };
              }
              if (payload.markMissedItemId === item.id) {
                return { ...item, missed: true, completed: false };
              }
              if (
                payload.rescheduleItemId === item.id &&
                typeof payload.newScheduledDate === 'string'
              ) {
                return { ...item, scheduledDate: payload.newScheduledDate, missed: false };
              }
              return item;
            });
            return { ...plan, items: nextItems };
          }),
        );
      }
      return { previous };
    },
    onSuccess: (updatedPlan, { planId }) => {
      queryClient.setQueryData<StudyPlanRecord[]>(['study-plans'], (current) =>
        current ? current.map((plan) => (plan.id === planId ? updatedPlan : plan)) : current,
      );
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['study-plans'], context.previous);
      }
      toast({
        variant: 'error',
        title: 'Could not update study plan item',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const updatePlanDatesMutation = useMutation({
    mutationFn: ({
      planId,
      startDate,
      endDate,
    }: {
      planId: string;
      startDate: string;
      endDate: string;
    }) =>
      apiRequest(`/study-plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify({
          startDate: new Date(`${startDate}T12:00:00`).toISOString(),
          endDate: new Date(`${endDate}T12:00:00`).toISOString(),
        }),
      }),
    onSuccess: (_data, variables) => {
      setPlanDateEdits((current) => {
        const next = { ...current };
        delete next[variables.planId];
        return next;
      });
      toast({ variant: 'success', title: 'Study plan dates updated' });
      queryClient.invalidateQueries({ queryKey: ['study-plans'] });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not update study plan dates',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const topicsForRoadmap = selectedRoadmapQuery.data?.sections.flatMap((s) => s.topics) || [];

  const formattedClock = `${String(Math.floor(elapsedSeconds / 3600)).padStart(
    2,
    '0',
  )}:${String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60,
  ).padStart(2, '0')}`;

  const todayKey = new Date().toLocaleDateString('en-CA');
  const { todayMinutes, weeklyMinutes } = useMemo(() => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const sevenKey = sevenDaysAgo.toLocaleDateString('en-CA');
    let today = 0;
    let weekly = 0;
    for (const s of sessionsQuery.data || []) {
      if (!s.completed) continue;
      const key = new Date(s.startedAt).toLocaleDateString('en-CA');
      if (key === todayKey) today += s.durationMinutes || 0;
      if (key >= sevenKey) weekly += s.durationMinutes || 0;
    }
    return { todayMinutes: today, weeklyMinutes: weekly };
  }, [sessionsQuery.data, todayKey]);

  const weeklyGoalMinutes = 1500; // 25h target
  const weeklyPct = Math.min(100, Math.round((weeklyMinutes / weeklyGoalMinutes) * 100));
  const ringCirc = 2 * Math.PI * 14;
  const ringOffset = ringCirc * (1 - weeklyPct / 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-navy-900 dark:text-white">
            Study Planner &amp; Timer
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage daily study plans, track scheduled topics, and handle missed items.
          </p>
        </div>
        <Button variant="gradient" onClick={() => setPlanModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Study Plan
        </Button>
      </div>

      {/* Live Study Timer + Quick Summary & Recent Sessions */}
      {false && (
      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          className={cn(
            'border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]',
            focusMode ? 'lg:col-span-3 ring-2 ring-blue-500/30' : 'lg:col-span-2',
          )}
        >
          <CardHeader className="pb-2">
            <CardTitle>Study Session Tracker</CardTitle>
            <CardDescription>
              Start a live study timer or log completed study hours directly to a topic.
            </CardDescription>

            {/* Tab Underline Switcher */}
            <div className="mt-3 grid grid-cols-2 border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTrackerTab('timer')}
                className={cn(
                  'border-b-2 pb-2.5 text-center text-sm font-semibold transition',
                  trackerTab === 'timer'
                    ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-navy-900 dark:text-slate-400',
                )}
              >
                Live Timer
              </button>
              <button
                type="button"
                onClick={() => setTrackerTab('manual')}
                className={cn(
                  'border-b-2 pb-2.5 text-center text-sm font-semibold transition',
                  trackerTab === 'manual'
                    ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-navy-900 dark:text-slate-400',
                )}
              >
                Log Past Session
              </button>
            </div>
          </CardHeader>

          <CardContent className="space-y-5 pt-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="sp-rm">Roadmap</Label>
                <Select
                  id="sp-rm"
                  value={selectedRoadmapId}
                  onChange={(e) => {
                    setSelectedRoadmapId(e.target.value);
                    setSelectedTopicId('');
                  }}
                >
                  <option value="">General Study (No specific roadmap)</option>
                  {(roadmapsQuery.data?.items || []).map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      {rm.title}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="sp-top">Topic (optional)</Label>
                <Select
                  id="sp-top"
                  value={selectedTopicId}
                  onChange={(e) => setSelectedTopicId(e.target.value)}
                  disabled={!selectedRoadmapId}
                >
                  <option value="">Any topic</option>
                  {topicsForRoadmap.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="sp-notes">Session Notes</Label>
              <Textarea
                id="sp-notes"
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="What did you build, read, or practice in this session?"
              />
            </div>

            {trackerTab === 'timer' ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-6 text-center dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {pomodoroMode ? 'Pomodoro Timer (25m Focus)' : 'Live Study Clock'}
                  </span>
                  {activeSessionId && (
                    <Badge variant={timerPaused ? 'slate' : 'blue'}>
                      {timerPaused ? 'Paused' : 'Running'}
                    </Badge>
                  )}
                </div>

                <p className="mt-2 font-mono text-5xl font-extrabold tracking-wider text-navy-900 dark:text-white">
                  {formattedClock}
                </p>

                {pomodoroMode && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Next break reminder in{' '}
                    {formatMinutes(Math.max(1, 25 - (Math.floor(elapsedSeconds / 60) % 25)))}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={pomodoroMode ? 'primary' : 'outline'}
                    onClick={() => setPomodoroMode((v) => !v)}
                    className="rounded-xl"
                  >
                    <Timer className="h-3.5 w-3.5" />
                    Pomodoro: {pomodoroMode ? 'On' : 'Off'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={focusMode ? 'primary' : 'outline'}
                    onClick={() => setFocusMode((v) => !v)}
                    className="rounded-xl"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Focus Mode
                  </Button>
                  {!activeSessionId ? (
                    <Button
                      variant="gradient"
                      loading={startLiveMutation.isPending}
                      disabled={startLiveMutation.isPending || activeSessionQuery.isLoading}
                      onClick={() => startLiveMutation.mutate()}
                      className="rounded-xl"
                    >
                      <Play className="h-4 w-4" />
                      Start Live Session
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        loading={pauseResumeMutation.isPending}
                        disabled={pauseResumeMutation.isPending}
                        onClick={() => pauseResumeMutation.mutate(timerPaused ? 'resume' : 'pause')}
                        className="rounded-xl"
                      >
                        {timerPaused ? (
                          <>
                            <Play className="h-4 w-4" />
                            Resume
                          </>
                        ) : (
                          <>
                            <Pause className="h-4 w-4" />
                            Pause
                          </>
                        )}
                      </Button>
                      <Button
                        variant="primary"
                        loading={finishLiveMutation.isPending}
                        disabled={finishLiveMutation.isPending}
                        onClick={() => finishLiveMutation.mutate(false)}
                        className="rounded-xl"
                      >
                        <Square className="h-4 w-4" />
                        Finish &amp; Save
                      </Button>
                      {selectedTopicId && (
                        <Button
                          variant="gradient"
                          loading={finishLiveMutation.isPending}
                          disabled={finishLiveMutation.isPending}
                          onClick={() => finishLiveMutation.mutate(true)}
                          className="rounded-xl"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Finish &amp; Complete Topic
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={discardLiveMutation.isPending}
                        disabled={discardLiveMutation.isPending}
                        onClick={() => discardLiveMutation.mutate()}
                      >
                        <XCircle className="h-4 w-4 text-slate-500" />
                        Discard
                      </Button>
                    </>
                  )}
                </div>

                <div className="mt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant={ambientOn ? 'primary' : 'outline'}
                    onClick={() => setAmbientOn((v) => !v)}
                    className="rounded-xl text-xs"
                  >
                    <Music className="h-3.5 w-3.5" />
                    Ambient Sounds ({ambientOn ? 'Soft Rain On' : 'Off'})
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="w-48">
                  <Label htmlFor="sp-manual">Duration (minutes)</Label>
                  <Input
                    id="sp-manual"
                    type="number"
                    min={1}
                    max={1440}
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(Number(e.target.value) || 30)}
                  />
                </div>
                <Button
                  variant="gradient"
                  loading={logManualMutation.isPending}
                  onClick={() => logManualMutation.mutate()}
                  className="rounded-xl"
                >
                  <Clock className="h-4 w-4" />
                  Log Completed Session
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column: Today/Weekly Summary + Recent Study Sessions */}
        {!focusMode && (
          <div className="space-y-5">
            {/* Compact Today & Weekly Goal Card */}
            <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
              <CardContent className="grid grid-cols-2 gap-3 p-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Total Today:
                    </p>
                    <p className="truncate font-display text-base font-bold text-navy-900 dark:text-white">
                      {formatMinutes(todayMinutes)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <svg
                    viewBox="0 0 36 36"
                    className="h-9 w-9 shrink-0 -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      fill="none"
                      className="text-slate-200 dark:text-slate-700"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      stroke="#4F46E5"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      fill="none"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Weekly Goal:
                    </p>
                    <p className="truncate font-display text-sm font-bold text-navy-900 dark:text-white">
                      {formatMinutes(weeklyMinutes)} / 25h
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Recent Study Sessions */}
            <Card className="border-slate-200/90 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">Recent Study Sessions</CardTitle>
                    <CardDescription>Real logged study history</CardDescription>
                  </div>
                  <Link
                    to="/analytics"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    View All
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="max-h-[380px] space-y-2.5 overflow-y-auto">
                {(sessionsQuery.data || []).length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No study sessions recorded yet. Start your first timer or log a session!
                  </p>
                ) : (
                  sessionsQuery.data?.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-navy-900 dark:text-white">
                        <span className="truncate">
                          {s.topic?.title || s.roadmap?.title || 'General Study'}
                        </span>
                        <Badge variant={s.completed ? 'green' : 'blue'}>
                          {s.completed ? formatMinutes(s.durationMinutes) : 'Active'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-slate-500 dark:text-slate-400">
                        {new Date(s.startedAt).toLocaleString()}
                      </p>
                      {s.notes && (
                        <p className="mt-1.5 text-slate-700 dark:text-slate-300 line-clamp-2">
                          {s.notes}
                        </p>
                      )}
                      {s.roadmap?.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRoadmapId(s.roadmap!.id);
                            setSelectedTopicId(s.topic?.id || '');
                            toast({ title: `Loaded "${s.roadmap!.title}" into tracker` });
                          }}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Quick reopen
                        </button>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
      )}

      {/* Scheduled Study Plans */}
      {!focusMode && (
        <Card>
          <CardHeader>
            <CardTitle>Scheduled Study Plans</CardTitle>
            <CardDescription>
              Track daily scheduled topics, mark missed sessions, or reschedule them to a new date.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {(plansQuery.data || []).length === 0 ? (
              <p className="text-sm text-slate-500">
                No study plans yet. Create one manually or ask Zuno AI Study Planner to schedule
                your pending topics.
              </p>
            ) : (
              plansQuery.data?.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-navy-900">{plan.title}</h4>
                      <p className="text-xs text-slate-500">
                        {new Date(plan.startDate).toLocaleDateString()} –{' '}
                        {new Date(plan.endDate).toLocaleDateString()}
                        {plan.roadmap && ` · ${plan.roadmap.title}`}
                      </p>
                    </div>
                    <Badge variant="blue">
                      {plan.items.filter((i) => i.completed).length} / {plan.items.length} done
                    </Badge>
                  </div>

                  {(() => {
                    const dates = planDateEdits[plan.id] ?? {
                      startDate: plan.startDate.slice(0, 10),
                      endDate: plan.endDate.slice(0, 10),
                    };
                    const hasChanges =
                      dates.startDate !== plan.startDate.slice(0, 10) ||
                      dates.endDate !== plan.endDate.slice(0, 10);
                    return (
                      <div className="mb-3 flex flex-wrap items-end gap-2">
                        <div>
                          <Label htmlFor={`plan-start-${plan.id}`} className="text-xs">
                            Start date
                          </Label>
                          <Input
                            id={`plan-start-${plan.id}`}
                            type="date"
                            value={dates.startDate}
                            onChange={(event) =>
                              setPlanDateEdits((current) => ({
                                ...current,
                                [plan.id]: { ...dates, startDate: event.target.value },
                              }))
                            }
                          />
                        </div>
                        <div>
                          <Label htmlFor={`plan-end-${plan.id}`} className="text-xs">
                            End date
                          </Label>
                          <Input
                            id={`plan-end-${plan.id}`}
                            type="date"
                            value={dates.endDate}
                            onChange={(event) =>
                              setPlanDateEdits((current) => ({
                                ...current,
                                [plan.id]: { ...dates, endDate: event.target.value },
                              }))
                            }
                          />
                        </div>
                        {hasChanges && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={updatePlanDatesMutation.isPending}
                            onClick={() =>
                              updatePlanDatesMutation.mutate({
                                planId: plan.id,
                                startDate: dates.startDate,
                                endDate: dates.endDate,
                              })
                            }
                          >
                            Save dates
                          </Button>
                        )}
                      </div>
                    );
                  })()}

                  <div className="space-y-2">
                    {plan.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm"
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={item.completed}
                            onChange={() =>
                              updatePlanItemMutation.mutate({
                                planId: plan.id,
                                payload: {
                                  toggleItemId: item.id,
                                  toggleCompleted: !item.completed,
                                },
                              })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <div>
                            <p
                              className={`font-medium ${
                                item.completed ? 'line-through text-slate-400' : 'text-navy-900'
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="flex items-center gap-1.5 text-xs text-slate-500">
                              <Calendar className="h-3 w-3" />
                              {new Date(item.scheduledDate).toLocaleDateString()} ·{' '}
                              {item.plannedMinutes} mins
                              {item.missed && (
                                <Badge variant="red" className="ml-1">
                                  Missed
                                </Badge>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {!item.completed && !item.missed && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                updatePlanItemMutation.mutate({
                                  planId: plan.id,
                                  payload: { markMissedItemId: item.id },
                                })
                              }
                            >
                              <XCircle className="h-3.5 w-3.5 text-amber-600" />
                              Mark Missed
                            </Button>
                          )}
                          {item.missed && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                const tomorrow = new Date();
                                tomorrow.setDate(tomorrow.getDate() + 1);
                                updatePlanItemMutation.mutate({
                                  planId: plan.id,
                                  payload: {
                                    rescheduleItemId: item.id,
                                    newScheduledDate: tomorrow.toISOString(),
                                  },
                                });
                              }}
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-blue-600" />
                              Reschedule Tomorrow
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      <Dialog
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title="Create Study Plan"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createPlanMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="np-title">Plan Title</Label>
            <Input
              id="np-title"
              required
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder="e.g. Week 1 Systems Focus"
            />
          </div>
          <div>
            <Label htmlFor="np-item">First Scheduled Topic / Session</Label>
            <Input
              id="np-item"
              required
              value={planItemTitle}
              onChange={(e) => setPlanItemTitle(e.target.value)}
              placeholder="e.g. Read Chapters 1-2 & implement lab"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="np-date">Date</Label>
              <Input
                id="np-date"
                type="date"
                required
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="np-mins">Planned Minutes</Label>
              <Input
                id="np-mins"
                type="number"
                min={10}
                value={planMinutes}
                onChange={(e) => setPlanMinutes(Number(e.target.value) || 60)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPlanModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" loading={createPlanMutation.isPending}>
              Create Plan
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
