import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { apiRequest } from '../lib/api';

type Item = { id: string; topicId: string | null; title: string; scheduledDate: string; plannedMinutes: number; completed: boolean; missed: boolean; notes: string };
type Plan = { id: string; title: string; startDate: string; endDate: string; notes: string; items: Item[]; roadmap?: { title: string } | null };

function localDateValue(value: string): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function StudyPlannerPage() {
  const queryClient = useQueryClient();
  const plans = useQuery({ queryKey: ['study-plans'], queryFn: () => apiRequest<Plan[]>('/study-plans') });
  const [error, setError] = useState('');
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: object }) => apiRequest(`/study-plans/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    onSuccess: () => { setError(''); void queryClient.invalidateQueries({ queryKey: ['study-plans'] }); },
    onError: (err) => setError(err instanceof Error ? err.message : 'Could not update plan'),
  });
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-bold">Study Planner</h1><p className="text-sm text-[var(--rc-text-secondary)]">Your saved study schedules</p></div>
    {plans.isLoading && <p>Loading study plans…</p>}
    {plans.isError && <p role="alert">Could not load study plans.</p>}
    {error && <p role="alert">{error}</p>}
    {plans.data?.length === 0 && <p>No study plans yet. <Link className="text-[var(--rc-primary)]" to="/ai?tab=planner">Create one with Zuno AI</Link>.</p>}
    {plans.data?.map((plan) => <Card key={plan.id}>
      <CardHeader><CardTitle>{plan.title}</CardTitle><p className="text-sm text-[var(--rc-text-secondary)]">{plan.roadmap?.title} · {new Date(plan.startDate).toLocaleDateString()} – {new Date(plan.endDate).toLocaleDateString()}</p></CardHeader>
      <CardContent className="space-y-3">
        {plan.items.map((item) => <div key={item.id} className="rounded-lg border border-[var(--rc-border)] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{item.title}</strong><p className="text-sm text-[var(--rc-text-secondary)]">{new Date(item.scheduledDate).toLocaleDateString()} · {item.plannedMinutes} minutes · {item.completed ? 'Completed' : item.missed ? 'Missed' : 'Planned'}</p></div>
          <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={update.isPending} onClick={() => update.mutate({ id: plan.id, data: { toggleItemId: item.id } })}>{item.completed ? 'Undo completion' : 'Complete'}</Button><Button variant="outline" disabled={update.isPending} onClick={() => update.mutate({ id: plan.id, data: { markMissedItemId: item.id } })}>Missed</Button></div></div>
          <label className="text-sm">Reschedule <input type="date" className="ml-2 rounded border border-[var(--rc-border)] bg-transparent p-1" value={localDateValue(item.scheduledDate)} onChange={(event) => { if (event.target.value) { const date = new Date(item.scheduledDate); const [year, month, day] = event.target.value.split('-').map(Number); date.setFullYear(year, month - 1, day); const extendsPlan = date > new Date(plan.endDate); if (extendsPlan && !window.confirm("Extend the plan end date to include this item?")) return; update.mutate({ id: plan.id, data: { rescheduleItemId: item.id, newScheduledDate: date.toISOString(), ...(extendsPlan ? { endDate: date.toISOString() } : {}) } }); } }} /></label>
          <Button variant="outline" disabled={update.isPending} onClick={() => { const title = window.prompt('Edit item title', item.title); if (title?.trim()) update.mutate({ id: plan.id, data: { items: plan.items.map((entry) => ({ ...entry, title: entry.id === item.id ? title.trim() : entry.title })) } }); }}>Edit title</Button>
        </div>)}
      </CardContent>
    </Card>)}
  </div>;
}
