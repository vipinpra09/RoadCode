import { useQuery } from '@tanstack/react-query';
import { Eye, Search, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { Input, Select } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { apiRequest } from '../../lib/api';

interface AuditRow {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
  actor: { id: string; username: string; name: string; role: string } | null;
}

export function AdminSecurityPage() {
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditRow | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'audit-logs', search, action, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (search.trim()) params.set('search', search.trim());
      if (action !== 'ALL') params.set('action', action);
      return apiRequest<{
        items: AuditRow[];
        actions: string[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/admin/audit-logs?${params.toString()}`);
    },
  });

  const items = query.data?.items || [];
  const actions = query.data?.actions || [];
  const pagination = query.data?.pagination;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] px-4 py-3 text-xs text-[var(--rc-text-secondary)]">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--rc-primary)]" />
        <span>
          Audit logs are append-only. Administrators cannot edit or delete historical audit events.
        </span>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--rc-placeholder)]" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search action, target, or admin username..."
            className="pl-9"
          />
        </div>
        <Select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="sm:w-56"
        >
          <option value="ALL">All Actions</option>
          {actions.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </Select>
      </div>

      <Card className="overflow-hidden border-[var(--rc-border)]">
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rc-text-secondary)]">No audit events recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-xs uppercase text-[var(--rc-text-secondary)]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rc-border)]">
                  {items.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5 text-xs text-[var(--rc-text-secondary)]">
                        {new Date(row.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs">
                        {row.actor ? `@${row.actor.username}` : 'system'}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="blue">{row.action}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        {row.targetType}
                        {row.targetId ? ` (${row.targetId.slice(0, 8)}…)` : ''}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-[var(--rc-text-secondary)]">
                        {row.ipAddress || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button size="sm" variant="ghost" onClick={() => setSelected(row)}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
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
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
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
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Audit Event Details"
        maxWidth="max-w-lg"
      >
        {selected && (
          <div className="space-y-3 text-xs">
            <p>
              <strong>Event ID:</strong> <span className="font-mono">{selected.id}</span>
            </p>
            <p>
              <strong>Action:</strong> {selected.action}
            </p>
            <p>
              <strong>Target:</strong> {selected.targetType} ({selected.targetId || 'none'})
            </p>
            <pre className="max-h-64 overflow-auto rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3 font-mono text-[11px] text-[var(--rc-text)]">
              {JSON.stringify(selected.metadata, null, 2)}
            </pre>
          </div>
        )}
      </Dialog>
    </div>
  );
}
