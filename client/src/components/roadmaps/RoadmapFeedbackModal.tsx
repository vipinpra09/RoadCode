import { useMutation, useQuery } from '@tanstack/react-query';
import type {
  Difficulty,
  RoadmapCommunitySummary,
  RoadmapFeedbackEntry,
} from '@roadcode/shared';
import { Clock, MessageSquare, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { DIFFICULTY_LABELS } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';

interface FeedbackResponse {
  summary: RoadmapCommunitySummary;
  entries: RoadmapFeedbackEntry[];
  myFeedback: RoadmapFeedbackEntry | null;
}

const DIFFICULTY_OPTIONS: Difficulty[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'];

export function RoadmapFeedbackModal({
  open,
  onClose,
  roadmapId,
  roadmapTitle,
}: {
  open: boolean;
  onClose: () => void;
  roadmapId: string;
  roadmapTitle: string;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [perceivedDifficulty, setPerceivedDifficulty] = useState<Difficulty | ''>('');
  const [hoursSpent, setHoursSpent] = useState('');
  const [comment, setComment] = useState('');

  const endpoint = user ? `/roadmaps/${roadmapId}/feedback` : `/roadmaps/public/${roadmapId}/feedback`;

  const query = useQuery({
    queryKey: ['roadmap-feedback', roadmapId, Boolean(user)],
    queryFn: () => apiRequest<FeedbackResponse>(endpoint),
    enabled: open && Boolean(roadmapId),
  });

  useEffect(() => {
    if (query.data?.myFeedback) {
      setPerceivedDifficulty(query.data.myFeedback.perceivedDifficulty ?? '');
      setHoursSpent(query.data.myFeedback.hoursSpent ? String(query.data.myFeedback.hoursSpent) : '');
      setComment(query.data.myFeedback.comment || '');
    }
  }, [query.data?.myFeedback]);

  const submitMutation = useMutation({
    mutationFn: () =>
      apiRequest<FeedbackResponse>(`/roadmaps/${roadmapId}/feedback`, {
        method: 'PUT',
        body: JSON.stringify({
          perceivedDifficulty: perceivedDifficulty || null,
          hoursSpent: hoursSpent.trim() ? Number(hoursSpent) : null,
          comment: comment.trim(),
        }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['roadmap-feedback', roadmapId, true], data);
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['roadmap', roadmapId] });
      toast({ variant: 'success', title: 'Feedback saved' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save feedback',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const summary = query.data?.summary;
  const entries = query.data?.entries ?? [];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Community Feedback"
      description={roadmapTitle}
      maxWidth="max-w-lg"
    >
      <div className="space-y-5">
        {summary && (
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-700 dark:bg-[#11192C]">
              <p className="text-base font-bold text-navy-900 dark:text-white">
                {summary.feedbackCount}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Reviews</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-700 dark:bg-[#11192C]">
              <p className="text-base font-bold text-navy-900 dark:text-white">
                {summary.avgHoursSpent ? `${summary.avgHoursSpent}h` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Avg. Time</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-700 dark:bg-[#11192C]">
              <p className="text-sm font-bold text-navy-900 dark:text-white">
                {summary.topDifficulty ? DIFFICULTY_LABELS[summary.topDifficulty] : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Reported Level</p>
            </div>
          </div>
        )}

        {user ? (
          <form
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-[#0B1120]"
            onSubmit={(e) => {
              e.preventDefault();
              submitMutation.mutate();
            }}
          >
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {query.data?.myFeedback ? 'Update Your Feedback' : 'Share Your Experience'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Perceived Difficulty
                </label>
                <select
                  value={perceivedDifficulty}
                  onChange={(e) => setPerceivedDifficulty(e.target.value as Difficulty | '')}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">Not specified</option>
                  {DIFFICULTY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {DIFFICULTY_LABELS[opt]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Hours Taken
                </label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={hoursSpent}
                  onChange={(e) => setHoursSpent(e.target.value)}
                  placeholder="e.g. 24"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Short Tip / Comment
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="What helped most or what should learners expect?"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" variant="primary" loading={submitMutation.isPending}>
                <Send className="h-3.5 w-3.5" />
                Save Feedback
              </Button>
            </div>
          </form>
        ) : (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-300">
            Sign in to submit your difficulty rating, time taken, and tips for other learners.
          </p>
        )}

        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
          {entries.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              <MessageSquare className="mx-auto mb-1.5 h-5 w-5 opacity-50" />
              No community feedback yet. Be the first to share!
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#11192C]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-navy-900 dark:text-white">
                    @{entry.username}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {entry.perceivedDifficulty && (
                      <Badge variant="blue" className="text-[10px]">
                        {DIFFICULTY_LABELS[entry.perceivedDifficulty]}
                      </Badge>
                    )}
                    {entry.hoursSpent && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <Clock className="h-3 w-3" />
                        {entry.hoursSpent}h
                      </span>
                    )}
                  </div>
                </div>
                {entry.comment && (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {entry.comment}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </Dialog>
  );
}
