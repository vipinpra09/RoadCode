import { useMutation, useQuery } from '@tanstack/react-query';
import { Eye, Search, Shield, Trash2, UserCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { Input, Select } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';

interface AdminUserRow {
  id: string;
  name: string;
  username: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  lastActiveAt: string | null;
  createdAt: string;
  roadmapCount: number;
  totalTopics: number;
  completedTopics: number;
  studySessionCount: number;
}

interface AdminUserDetail {
  id: string;
  name: string;
  username: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  lastActiveAt: string | null;
  suspendedReason: string;
  createdAt: string;
  completedTopics: number;
  roadmaps: Array<{
    id: string;
    title: string;
    category: string;
    visibility: string;
    status: string;
    _count: { sections: number; topics: number };
  }>;
  _count: {
    roadmaps: number;
    topics: number;
    resources: number;
    studySessions: number;
    grievanceTickets: number;
  };
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [detailUserId, setDetailUserId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: 'role' | 'status' | 'delete';
    user: AdminUserRow;
    nextRole?: 'USER' | 'ADMIN';
    nextStatus?: 'ACTIVE' | 'SUSPENDED';
  } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'users', search, role, status, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (role !== 'ALL') params.set('role', role);
      if (status !== 'ALL') params.set('status', status);
      return apiRequest<{
        items: AdminUserRow[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/admin/users?${params.toString()}`);
    },
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'user-detail', detailUserId],
    queryFn: () => apiRequest<AdminUserDetail>(`/admin/users/${detailUserId}`),
    enabled: Boolean(detailUserId),
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, nextRole, reason }: { id: string; nextRole: string; reason: string }) =>
      apiRequest(`/admin/users/${id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole, reason }),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'User role updated' });
      setConfirmAction(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Role update failed', description: err.message }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, nextStatus, reason }: { id: string; nextStatus: string; reason: string }) =>
      apiRequest(`/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, reason }),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Account status updated' });
      setConfirmAction(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Status update failed', description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'User account deleted' });
      setConfirmAction(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Deletion failed', description: err.message }),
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
            placeholder="Search by username or name..."
            className="pl-9"
          />
        </div>
        <Select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          className="sm:w-40"
        >
          <option value="ALL">All Roles</option>
          <option value="USER">USER</option>
          <option value="ADMIN">ADMIN</option>
        </Select>
        <Select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="sm:w-44"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </Select>
      </div>

      <Card className="overflow-hidden border-[var(--rc-border)]">
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : query.isError ? (
            <div className="flex flex-col items-center justify-between gap-3 p-6 text-center sm:flex-row sm:text-left">
              <div>
                <p className="font-semibold text-[var(--rc-danger-text)]">
                  Failed to load users
                </p>
                <p className="text-xs text-[var(--rc-text-secondary)]">
                  {query.error instanceof Error ? query.error.message : 'Please try again.'}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rc-text-secondary)]">No matching users found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-xs uppercase text-[var(--rc-text-secondary)]">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Roadmaps</th>
                    <th className="px-4 py-3">Progress</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-4 py-3">Last Active</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rc-border)]">
                  {items.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    const pct =
                      u.totalTopics > 0
                        ? Math.round((u.completedTopics / u.totalTopics) * 100)
                        : 0;
                    return (
                      <tr key={u.id} className="hover:bg-[var(--rc-bg-secondary)]">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[var(--rc-text)]">
                            {u.name || u.username}
                          </div>
                          <div className="font-mono text-xs text-[var(--rc-text-secondary)]">@{u.username}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={u.role === 'ADMIN' ? 'blue' : 'slate'}>{u.role}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={u.status === 'ACTIVE' ? 'green' : 'red'}>
                            {u.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">{u.roadmapCount}</td>
                        <td className="px-4 py-3">
                          {u.completedTopics}/{u.totalTopics} ({pct}%)
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--rc-text-secondary)]">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--rc-text-secondary)]">
                          {u.lastActiveAt ? new Date(u.lastActiveAt).toLocaleDateString() : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDetailUserId(u.id)}
                              title="View details"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {!isSelf && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setConfirmAction({
                                      type: 'role',
                                      user: u,
                                      nextRole: u.role === 'ADMIN' ? 'USER' : 'ADMIN',
                                    })
                                  }
                                  title={u.role === 'ADMIN' ? 'Demote to USER' : 'Promote to ADMIN'}
                                >
                                  <Shield className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setConfirmAction({
                                      type: 'status',
                                      user: u,
                                      nextStatus: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                                    })
                                  }
                                  title={u.status === 'ACTIVE' ? 'Suspend account' : 'Reactivate'}
                                >
                                  {u.status === 'ACTIVE' ? (
                                    <UserX className="h-3.5 w-3.5 text-[var(--rc-warning-text)]" />
                                  ) : (
                                    <UserCheck className="h-3.5 w-3.5 text-[var(--rc-success-text)]" />
                                  )}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setConfirmAction({ type: 'delete', user: u })}
                                  title="Delete account"
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-[var(--rc-danger-text)]" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[var(--rc-text-secondary)]">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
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

      {/* User Detail Modal */}
      <Dialog
        open={Boolean(detailUserId)}
        onClose={() => setDetailUserId(null)}
        title="User Account Details"
        maxWidth="max-w-2xl"
      >
        {detailQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : detailQuery.data ? (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-[var(--rc-text-secondary)]">Username</p>
                <p className="font-semibold text-[var(--rc-text)]">@{detailQuery.data.username}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--rc-text-secondary)]">Role & Status</p>
                <div className="mt-1 flex gap-2">
                  <Badge variant="blue">{detailQuery.data.role}</Badge>
                  <Badge variant={detailQuery.data.status === 'ACTIVE' ? 'green' : 'red'}>
                    {detailQuery.data.status}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-xs text-[var(--rc-text-secondary)]">Completed Topics</p>
                <p className="font-semibold text-[var(--rc-text)]">
                  {detailQuery.data.completedTopics} / {detailQuery.data._count.topics}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--rc-text-secondary)]">Study Sessions</p>
                <p className="font-semibold text-[var(--rc-text)]">{detailQuery.data._count.studySessions}</p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-[var(--rc-text)]">Roadmaps ({detailQuery.data.roadmaps.length})</h4>
              <div className="max-h-52 space-y-2 overflow-y-auto">
                {detailQuery.data.roadmaps.map((rm) => (
                  <div
                    key={rm.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--rc-border)] px-3 py-2"
                  >
                    <div>
                      <p className="font-medium text-[var(--rc-text)]">{rm.title}</p>
                      <p className="text-xs text-[var(--rc-text-secondary)]">
                        {rm.category} · {rm._count.sections} phases · {rm._count.topics} topics
                      </p>
                    </div>
                    <Badge variant={rm.visibility === 'PUBLIC' ? 'blue' : 'slate'}>
                      {rm.visibility}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* Confirmation Dialog */}
      {confirmAction && (
        <AdminConfirmDialog
          open
          onClose={() => setConfirmAction(null)}
          loading={
            roleMutation.isPending || statusMutation.isPending || deleteMutation.isPending
          }
          variant={confirmAction.type === 'delete' ? 'danger' : 'primary'}
          requireReason={confirmAction.type !== 'delete'}
          title={
            confirmAction.type === 'role'
              ? `Change Role for @${confirmAction.user.username}`
              : confirmAction.type === 'status'
                ? `${confirmAction.nextStatus === 'SUSPENDED' ? 'Suspend' : 'Reactivate'} @${confirmAction.user.username}`
                : `Delete @${confirmAction.user.username}`
          }
          description={
            confirmAction.type === 'role'
              ? `This will change @${confirmAction.user.username}'s role to ${confirmAction.nextRole}.`
              : confirmAction.type === 'status'
                ? confirmAction.nextStatus === 'SUSPENDED'
                  ? 'Suspending revokes all active sessions and blocks sign-in.'
                  : 'Reactivating allows the user to sign in again.'
                : 'This permanently deletes the account and its cascaded personal records. This cannot be undone.'
          }
          confirmLabel={confirmAction.type === 'delete' ? 'Delete Account' : 'Confirm'}
          onConfirm={(reason) => {
            if (confirmAction.type === 'role' && confirmAction.nextRole) {
              roleMutation.mutate({
                id: confirmAction.user.id,
                nextRole: confirmAction.nextRole,
                reason,
              });
            } else if (confirmAction.type === 'status' && confirmAction.nextStatus) {
              statusMutation.mutate({
                id: confirmAction.user.id,
                nextStatus: confirmAction.nextStatus,
                reason,
              });
            } else if (confirmAction.type === 'delete') {
              deleteMutation.mutate(confirmAction.user.id);
            }
          }}
        />
      )}
    </div>
  );
}
