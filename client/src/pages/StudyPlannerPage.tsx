import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { formatMinutes } from '../lib/utils';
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

  const [selectedRoadmapId, setSelectedRoadmapId] = useState(
    searchParams.get('roadmapId') || '',
  );
  const [selectedTopicId, setSelectedTopicId] = useState(
    searchParams.get('topicId') || '',
  );
  const [sessionNotes, setSessionNotes] = useState('');
  const [manualMinutes, setManualMinutes] = useState(45);

  // Live timer state synced with active backend StudySession
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [pomodoroMode, setPomodoroMode] = useState(false);
  const [pomodoroNotifiedCycle, setPomodoroNotifiedCycle] = useState(0);
  const [focusMode, setFocusMode] = useState(false);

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
        (StudySessionRecord & {
          pausedAt: string | null;
          pausedSeconds: number;
          isPaused: boolean;
          elapsedSeconds: number;
        }) | null
      >('/study-sessions/active'),
    refetchOnWindowFocus: true,
  });

  const activeSession = activeSessionQuery.data ?? null;
  const activeSessionId = activeSession?.id ?? null;
  const timerPaused = Boolean(activeSession?.isPaused);

  useEffect(() => {
    if (!activeSession) {
      setElapsedSeconds(0);
      setPomodoroNotifiedCycle(0);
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
        if (cycle > 0 && cycle > pomodoroNotifiedCycle) {
          setPomodoroNotifiedCycle(cycle);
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
  }, [activeSession, pomodoroMode, pomodoroNotifiedCycle, toast]);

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
      setPomodoroNotifiedCycle(0);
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
    mutationFn: ({
      planId,
      payload,
    }: {
      planId: string;
      payload: Record<string, unknown>;
    }) =>
      apiRequest(`/study-plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['study-plans'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not update study plan item',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const topicsForRoadmap =
    selectedRoadmapQuery.data?.sections.flatMap((s) => s.topics) || [];

  const formattedClock = `${String(Math.floor(elapsedSeconds / 3600)).padStart(
    2,
    '0',
  )}:${String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60,
  ).padStart(2, '0')}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-navy-900">Study Planner &amp; Timer</h2>
          <p className="text-sm text-slate-500">
            Run live study sessions, manage daily study plans, and handle missed items.
          </p>
        </div>
        <Button variant="gradient" onClick={() => setPlanModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Study Plan
        </Button>
      </div>

      {/* Live Study Timer + Quick Log */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className={focusMode ? 'lg:col-span-3 ring-2 ring-blue-500/30' : 'lg:col-span-2'}>
          <CardHeader>
            <CardTitle>Study Session Tracker</CardTitle>
            <CardDescription>
              Start a live study timer or log completed study hours directly to a topic.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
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

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium text-slate-500">
                    {pomodoroMode ? 'Pomodoro Timer (25m Focus)' : 'Live Timer'}
                  </p>
                  {activeSessionId && (
                    <Badge variant={timerPaused ? 'slate' : 'blue'}>
                      {timerPaused ? 'Paused' : 'Running'}
                    </Badge>
                  )}
                </div>
                <p className="font-mono text-3xl font-bold text-navy-900">
                  {formattedClock}
                </p>
                {pomodoroMode && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Next break reminder in{' '}
                    {formatMinutes(Math.max(1, 25 - (Math.floor(elapsedSeconds / 60) % 25)))}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={pomodoroMode ? 'primary' : 'outline'}
                  onClick={() => setPomodoroMode((v) => !v)}
                >
                  Pomodoro {pomodoroMode ? 'On' : 'Off'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={focusMode ? 'primary' : 'outline'}
                  onClick={() => setFocusMode((v) => !v)}
                >
                  Focus Mode
                </Button>
                {!activeSessionId ? (
                  <Button
                    variant="gradient"
                    loading={startLiveMutation.isPending}
                    disabled={startLiveMutation.isPending || activeSessionQuery.isLoading}
                    onClick={() => startLiveMutation.mutate()}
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
                      onClick={() =>
                        pauseResumeMutation.mutate(timerPaused ? 'resume' : 'pause')
                      }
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
            </div>

            {!activeSessionId && (
              <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
                <div className="w-40">
                  <Label htmlFor="sp-manual">Log Past Session (mins)</Label>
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
                  variant="outline"
                  loading={logManualMutation.isPending}
                  onClick={() => logManualMutation.mutate()}
                >
                  <Clock className="h-4 w-4" />
                  Log Completed Session
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Sessions */}
        {!focusMode && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Study Sessions</CardTitle>
            <CardDescription>Real logged study history</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[420px] overflow-y-auto">
            {(sessionsQuery.data || []).length === 0 ? (
              <p className="text-sm text-slate-500">
                No study sessions recorded yet. Start your first timer or log a session!
              </p>
            ) : (
              sessionsQuery.data?.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold text-navy-900">
                    <span className="truncate">
                      {s.topic?.title || s.roadmap?.title || 'General Study'}
                    </span>
                    <Badge variant={s.completed ? 'green' : 'blue'}>
                      {s.completed ? formatMinutes(s.durationMinutes) : 'Active'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-slate-500">
                    {new Date(s.startedAt).toLocaleString()}
                  </p>
                  {s.notes && (
                    <p className="mt-1.5 text-slate-700 line-clamp-2">{s.notes}</p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
        )}
      </div>

      {/* Scheduled Study Plans */}
      {!focusMode && (
      <Card>
        <CardHeader>
          <CardTitle>Scheduled Study Plans</CardTitle>
          <CardDescription>
            Track daily scheduled topics, mark missed sessions, or reschedule them to a
            new date.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {(plansQuery.data || []).length === 0 ? (
            <p className="text-sm text-slate-500">
              No study plans yet. Create one manually or ask Zuno AI Study Planner to
              schedule your pending topics.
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
                    {plan.items.filter((i) => i.completed).length} / {plan.items.length}{' '}
                    done
                  </Badge>
                </div>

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
                              item.completed
                                ? 'line-through text-slate-400'
                                : 'text-navy-900'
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
            <Button
              type="button"
              variant="outline"
              onClick={() => setPlanModalOpen(false)}
            >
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
