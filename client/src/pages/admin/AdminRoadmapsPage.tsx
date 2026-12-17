import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Eye, Globe, Lock, Plus, Search, Star, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { Input, Label, Select, Textarea } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';

interface AdminRoadmapRow {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  status: string;
  isFeatured: boolean;
  moderationStatus: string;
  moderationReason: string;
  createdAt: string;
  updatedAt: string;
  creator: { id: string; username: string };
  phaseCount: number;
  topicCount: number;
  cloneCount: number;
}

export function AdminRoadmapsPage() {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState('ALL');
  const [moderationStatus, setModerationStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminRoadmapRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Computer Science');
  const [newDifficulty, setNewDifficulty] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT'>('INTERMEDIATE');
  const [newDailyMinutes, setNewDailyMinutes] = useState(60);
  const [newVisibility, setNewVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [newFeatured, setNewFeatured] = useState(true);
  const [newDescription, setNewDescription] = useState('');
  const [newSections, setNewSections] = useState<Array<{ title: string; topicsText: string }>>([
    { title: 'Foundations', topicsText: '' },
  ]);

  const query = useQuery({
    queryKey: ['admin', 'roadmaps', search, visibility, moderationStatus, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (visibility !== 'ALL') params.set('visibility', visibility);
      if (moderationStatus !== 'ALL') params.set('moderationStatus', moderationStatus);
      return apiRequest<{
        items: AdminRoadmapRow[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/admin/roadmaps?${params.toString()}`);
    },
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'roadmap-detail', detailId],
    queryFn: () =>
      apiRequest<{
        id: string;
        title: string;
        description: string;
        category: string;
        visibility: string;
        cloneCount: number;
        user: { username: string };
        sections: Array<{
          id: string;
          phaseLabel: string | null;
          title: string;
          topics: Array<{ id: string; title: string; difficulty: string }>;
        }>;
      }>(`/admin/roadmaps/${detailId}`),
    enabled: Boolean(detailId),
  });

  const moderateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiRequest(`/admin/roadmaps/${id}/moderation`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Roadmap moderation updated' });
      setRejectTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmaps'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Moderation failed', description: err.message }),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const sections = newSections
        .map((sec, idx) => ({
          title: sec.title.trim(),
          phaseLabel: `Phase ${idx + 1}`,
          topics: sec.topicsText
            .split(/[\n,]/)
            .map((t) => t.trim())
            .filter(Boolean)
            .map((title) => ({ title })),
        }))
        .filter((sec) => sec.title.length > 0);

      return apiRequest('/admin/roadmaps', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory.trim(),
          difficulty: newDifficulty,
          dailyStudyMinutes: Number(newDailyMinutes) || 60,
          visibility: newVisibility,
          isFeatured: newFeatured,
          description: newDescription.trim(),
          sections,
        }),
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Public roadmap created' });
      setCreateOpen(false);
      setNewTitle('');
      setNewCategory('Computer Science');
      setNewDifficulty('INTERMEDIATE');
      setNewDailyMinutes(60);
      setNewVisibility('PUBLIC');
      setNewFeatured(true);
      setNewDescription('');
      setNewSections([{ title: 'Foundations', topicsText: '' }]);
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Create failed', description: err.message }),
  });

  const items = query.data?.items || [];
  const pagination = query.data?.pagination;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search roadmaps, categories, or creators..."
            className="pl-9"
          />
        </div>
        <Select
          value={visibility}
          onChange={(e) => {
            setVisibility(e.target.value);
            setPage(1);
          }}
          className="sm:w-40"
        >
          <option value="ALL">All Visibility</option>
          <option value="PUBLIC">PUBLIC</option>
          <option value="PRIVATE">PRIVATE</option>
        </Select>
        <Select
          value={moderationStatus}
          onChange={(e) => {
            setModerationStatus(e.target.value);
            setPage(1);
          }}
          className="sm:w-48"
        >
          <option value="ALL">All Moderation</option>
          <option value="NONE">NONE</option>
          <option value="PENDING_REVIEW">PENDING_REVIEW</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
          <option value="REPORTED">REPORTED</option>
        </Select>
        <Button type="button" variant="gradient" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Public Roadmap
        </Button>
      </div>

      <Card className="overflow-hidden border-slate-200 dark:border-slate-800">
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No roadmaps found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
                  <tr>
                    <th className="px-4 py-3">Roadmap</th>
                    <th className="px-4 py-3">Creator</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3">Structure</th>
                    <th className="px-4 py-3">Clones</th>
                    <th className="px-4 py-3">Moderation</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((rm) => (
                    <tr key={rm.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-semibold text-navy-900 dark:text-white">
                          <span>{rm.title}</span>
                          {rm.isFeatured && <Badge variant="amber">Featured</Badge>}
                        </div>
                        <div className="text-xs text-slate-500">{rm.category}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">@{rm.creator.username}</td>
                      <td className="px-4 py-3">
                        <Badge variant={rm.visibility === 'PUBLIC' ? 'blue' : 'slate'}>
                          {rm.visibility}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {rm.phaseCount} phases · {rm.topicCount} topics
                      </td>
                      <td className="px-4 py-3">{rm.cloneCount}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            rm.moderationStatus === 'APPROVED'
                              ? 'green'
                              : rm.moderationStatus === 'REJECTED' ||
                                  rm.moderationStatus === 'REPORTED'
                                ? 'red'
                                : 'slate'
                          }
                        >
                          {rm.moderationStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDetailId(rm.id)}
                            title="Inspect roadmap"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: rm.id,
                                payload: { isFeatured: !rm.isFeatured },
                              })
                            }
                            title={rm.isFeatured ? 'Unfeature' : 'Feature'}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${rm.isFeatured ? 'fill-amber-400 text-amber-500' : ''}`}
                            />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: rm.id,
                                payload: {
                                  visibility: rm.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC',
                                },
                              })
                            }
                            title={rm.visibility === 'PUBLIC' ? 'Unpublish' : 'Publish'}
                          >
                            {rm.visibility === 'PUBLIC' ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Globe className="h-3.5 w-3.5 text-blue-600" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: rm.id,
                                payload: {
                                  moderationStatus: 'APPROVED',
                                  visibility: 'PUBLIC',
                                  moderationReason: '',
                                },
                              })
                            }
                            title="Approve"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRejectTarget(rm)}
                            title="Reject with reason"
                          >
                            <XCircle className="h-3.5 w-3.5 text-red-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} roadmaps)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title="Roadmap Inspection"
        maxWidth="max-w-2xl"
      >
        {detailQuery.isLoading ? (
          <Skeleton className="h-44 w-full" />
        ) : detailQuery.data ? (
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="text-lg font-bold">{detailQuery.data.title}</h3>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {detailQuery.data.description}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Creator: @{detailQuery.data.user.username} · Category: {detailQuery.data.category} ·
                Clones: {detailQuery.data.cloneCount}
              </p>
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {detailQuery.data.sections.map((sec) => (
                <div
                  key={sec.id}
                  className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                >
                  <p className="font-semibold">
                    {sec.phaseLabel ? `${sec.phaseLabel}: ` : ''}
                    {sec.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {sec.topics.length} topics:{' '}
                    {sec.topics
                      .slice(0, 5)
                      .map((t) => t.title)
                      .join(', ')}
                    {sec.topics.length > 5 ? '…' : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Dialog>

      {rejectTarget && (
        <AdminConfirmDialog
          open
          onClose={() => setRejectTarget(null)}
          loading={moderateMutation.isPending}
          variant="danger"
          requireReason
          title={`Reject "${rejectTarget.title}"`}
          description="Rejecting will mark this roadmap REJECTED and set its visibility to PRIVATE without affecting existing user clones."
          confirmLabel="Reject & Unpublish"
          reasonLabel="Rejection reason"
          onConfirm={(reason) =>
            moderateMutation.mutate({
              id: rejectTarget.id,
              payload: {
                moderationStatus: 'REJECTED',
                moderationReason: reason || 'Policy violation',
                visibility: 'PRIVATE',
              },
            })
          }
        />
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Public Roadmap"
        description="Publish a curated, pre-approved roadmap directly to the public catalog."
        maxWidth="max-w-2xl"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTitle.trim() || !newCategory.trim()) return;
            createMutation.mutate();
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-rm-title">Title</Label>
              <Input
                id="admin-rm-title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Distributed Systems Mastery"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-rm-category">Category</Label>
              <Input
                id="admin-rm-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="e.g. Systems Engineering"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="admin-rm-difficulty">Difficulty</Label>
              <Select
                id="admin-rm-difficulty"
                value={newDifficulty}
                onChange={(e) =>
                  setNewDifficulty(
                    e.target.value as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT',
                  )
                }
              >
                <option value="BEGINNER">BEGINNER</option>
                <option value="INTERMEDIATE">INTERMEDIATE</option>
                <option value="ADVANCED">ADVANCED</option>
                <option value="EXPERT">EXPERT</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-rm-minutes">Daily Study (min)</Label>
              <Input
                id="admin-rm-minutes"
                type="number"
                min={10}
                max={960}
                value={newDailyMinutes}
                onChange={(e) => setNewDailyMinutes(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-rm-visibility">Visibility</Label>
              <Select
                id="admin-rm-visibility"
                value={newVisibility}
                onChange={(e) => setNewVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}
              >
                <option value="PUBLIC">PUBLIC</option>
                <option value="PRIVATE">PRIVATE</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-rm-desc">Description</Label>
            <Textarea
              id="admin-rm-desc"
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="What learners will master in this public roadmap..."
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Phases &amp; Topics (optional)</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setNewSections((prev) => [
                    ...prev,
                    { title: `Phase ${prev.length + 1}`, topicsText: '' },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Phase
              </Button>
            </div>
            <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
              {newSections.map((sec, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      value={sec.title}
                      onChange={(e) =>
                        setNewSections((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, title: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder={`Phase ${idx + 1} title`}
                    />
                    {newSections.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setNewSections((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="Remove phase"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    )}
                  </div>
                  <Input
                    value={sec.topicsText}
                    onChange={(e) =>
                      setNewSections((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, topicsText: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Comma-separated topics (e.g. Raft, Paxos, Vector Clocks)"
                  />
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={newFeatured}
              onChange={(e) => setNewFeatured(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Feature this roadmap first for learners</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Publishing...' : 'Publish Roadmap'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
