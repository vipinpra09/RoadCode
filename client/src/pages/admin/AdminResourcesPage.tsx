import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Globe, Lock, Plus, Search, Trash2, XCircle } from 'lucide-react';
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
import { getSafeUrl } from '../../lib/utils';

interface AdminResourceRow {
  id: string;
  title: string;
  url: string | null;
  type: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  verified: boolean;
  moderationStatus: string;
  user: { id: string; username: string };
  roadmap: { id: string; title: string } | null;
  createdAt: string;
}

export function AdminResourcesPage() {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('ALL');
  const [visibility, setVisibility] = useState('ALL');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<AdminResourceRow | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newType, setNewType] = useState('DOCUMENTATION');
  const [newVisibility, setNewVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [newVerified, setNewVerified] = useState(true);
  const [newDescription, setNewDescription] = useState('');

  const query = useQuery({
    queryKey: ['admin', 'resources', search, type, visibility, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (type !== 'ALL') params.set('type', type);
      if (visibility !== 'ALL') params.set('visibility', visibility);
      return apiRequest<{
        items: AdminResourceRow[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/admin/resources?${params.toString()}`);
    },
  });

  const moderateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiRequest(`/admin/resources/${id}/moderation`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Resource updated' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/resources/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Resource removed' });
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Delete failed', description: err.message }),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) =>
      apiRequest<{ deletedCount: number }>('/admin/resources/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    onSuccess: (res) => {
      toast({
        variant: 'success',
        title: `Deleted ${res.deletedCount} resource${res.deletedCount === 1 ? '' : 's'}`,
      });
      setSelectedIds([]);
      setBulkDeleteOpen(false);
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Bulk delete failed', description: err.message }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/admin/resources', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          url: newUrl.trim() || null,
          type: newType,
          visibility: newVisibility,
          verified: newVerified,
          description: newDescription.trim(),
        }),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Public resource created' });
      setCreateOpen(false);
      setNewTitle('');
      setNewUrl('');
      setNewType('DOCUMENTATION');
      setNewVisibility('PUBLIC');
      setNewVerified(true);
      setNewDescription('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Create failed', description: err.message }),
  });

  const items = query.data?.items || [];
  const pagination = query.data?.pagination;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--rc-placeholder)]" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search resource title, URL, or owner..."
            className="pl-9"
          />
        </div>
        <Select
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
          className="sm:w-44"
        >
          <option value="ALL">All Types</option>
          <option value="DOCUMENTATION">DOCUMENTATION</option>
          <option value="ARTICLE">ARTICLE</option>
          <option value="COURSE">COURSE</option>
          <option value="YOUTUBE">YOUTUBE</option>
          <option value="GITHUB">GITHUB</option>
          <option value="BOOK">BOOK</option>
          <option value="OTHER">OTHER</option>
        </Select>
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
        {selectedIds.length > 0 && (
          <Button
            type="button"
            variant="outline"
            className="border-[var(--rc-danger-border)] text-[var(--rc-danger-text)] hover:bg-[var(--rc-danger-bg)]"
            onClick={() => setBulkDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete Selected ({selectedIds.length})
          </Button>
        )}
        <Button type="button" variant="gradient" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Public Resource
        </Button>
      </div>

      <Card className="overflow-hidden border-[var(--rc-border)]">
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rc-text-secondary)]">No resources found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-xs uppercase text-[var(--rc-text-secondary)]">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all resources on page"
                        checked={items.length > 0 && items.every((r) => selectedIds.includes(r.id))}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? items.map((r) => r.id) : [])
                        }
                        className="h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
                      />
                    </th>
                    <th className="px-4 py-3">Resource</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3">Moderation</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rc-border)]">
                  {items.map((res) => (
                    <tr key={res.id} className="hover:bg-[var(--rc-bg-secondary)]">
                      <td className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${res.title}`}
                          checked={selectedIds.includes(res.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, res.id]
                                : prev.filter((id) => id !== res.id),
                            )
                          }
                          className="h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--rc-text)]">
                          {res.title}
                        </div>
                        {(() => {
                          const safeUrl = getSafeUrl(res.url, true);
                          return safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[var(--rc-primary)] hover:underline"
                            >
                              <span className="max-w-xs truncate">{safeUrl}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          ) : null;
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="slate">{res.type}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">@{res.user.username}</td>
                      <td className="px-4 py-3">
                        <Badge variant={res.visibility === 'PUBLIC' ? 'blue' : 'slate'}>
                          {res.visibility}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            res.moderationStatus === 'APPROVED'
                              ? 'green'
                              : res.moderationStatus === 'REJECTED'
                                ? 'red'
                                : 'slate'
                          }
                        >
                          {res.moderationStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: res.id,
                                payload: {
                                  visibility: res.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC',
                                },
                              })
                            }
                            title={res.visibility === 'PUBLIC' ? 'Unpublish' : 'Publish'}
                          >
                            {res.visibility === 'PUBLIC' ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Globe className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: res.id,
                                payload: {
                                  moderationStatus: 'APPROVED',
                                  visibility: 'PUBLIC',
                                  verified: true,
                                },
                              })
                            }
                            title="Approve"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--rc-success-text)]" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: res.id,
                                payload: {
                                  moderationStatus: 'REJECTED',
                                  visibility: 'PRIVATE',
                                  verified: false,
                                },
                              })
                            }
                            title="Reject"
                          >
                            <XCircle className="h-3.5 w-3.5 text-[var(--rc-warning-text)]" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteTarget(res)}
                            title="Delete resource"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[var(--rc-danger-text)]" />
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
        <div className="flex items-center justify-between text-xs text-[var(--rc-text-secondary)]">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} resources)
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

      {deleteTarget && (
        <AdminConfirmDialog
          open
          onClose={() => setDeleteTarget(null)}
          loading={deleteMutation.isPending}
          variant="danger"
          title={`Delete "${deleteTarget.title}"`}
          description="This permanently removes this resource record."
          confirmLabel="Delete Resource"
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        />
      )}

      {bulkDeleteOpen && (
        <AdminConfirmDialog
          open
          onClose={() => setBulkDeleteOpen(false)}
          loading={bulkDeleteMutation.isPending}
          variant="danger"
          title={`Delete ${selectedIds.length} selected resource${selectedIds.length === 1 ? '' : 's'}`}
          description="This permanently removes all selected resource records from the database."
          confirmLabel="Delete Selected"
          onConfirm={() => bulkDeleteMutation.mutate(selectedIds)}
        />
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Public Resource"
        description="Publish a curated, pre-approved resource directly to the public catalog."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            createMutation.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="admin-res-title">Title</Label>
            <Input
              id="admin-res-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Designing Data-Intensive Applications"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-res-url">URL (optional)</Label>
            <Input
              id="admin-res-url"
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-res-type">Type</Label>
              <Select
                id="admin-res-type"
                value={newType}
                onChange={(e) => setNewType(e.target.value)}
              >
                <option value="DOCUMENTATION">DOCUMENTATION</option>
                <option value="ARTICLE">ARTICLE</option>
                <option value="COURSE">COURSE</option>
                <option value="YOUTUBE">YOUTUBE</option>
                <option value="GITHUB">GITHUB</option>
                <option value="BOOK">BOOK</option>
                <option value="OTHER">OTHER</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-res-visibility">Visibility</Label>
              <Select
                id="admin-res-visibility"
                value={newVisibility}
                onChange={(e) => setNewVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}
              >
                <option value="PUBLIC">PUBLIC</option>
                <option value="PRIVATE">PRIVATE</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-res-desc">Description</Label>
            <Textarea
              id="admin-res-desc"
              rows={3}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Concise summary of what learners will get from this resource..."
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-[var(--rc-text)]">
            <input
              type="checkbox"
              checked={newVerified}
              onChange={(e) => setNewVerified(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
            />
            <span>Mark as verified resource</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Publishing...' : 'Publish Resource'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
