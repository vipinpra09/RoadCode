import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, Search, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { AdminStatCard } from '../../components/admin/AdminStatCard';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { Input, Label, Select, Textarea } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';

interface PrivacyTicketRow {
  id: string;
  referenceCode: string;
  category: string;
  subject: string;
  description: string;
  status: string;
  assignedAdminId: string | null;
  resolutionNotes: string;
  resolutionDueAt: string;
  resolvedAt: string | null;
  createdAt: string;
  user: { id: string; username: string };
}

export function AdminPrivacyPage() {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [editing, setEditing] = useState<PrivacyTicketRow | null>(null);
  const [nextStatus, setNextStatus] = useState('IN_REVIEW');
  const [resolutionNotes, setResolutionNotes] = useState('');

  const query = useQuery({
    queryKey: ['admin', 'privacy-requests', search, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      return apiRequest<{
        summary: {
          pendingCount: number;
          resolvedCount: number;
          consentGrants: number;
          consentWithdrawals: number;
        };
        items: PrivacyTicketRow[];
      }>(`/admin/privacy/requests?${params.toString()}`);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      apiRequest(`/admin/privacy/requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          resolutionNotes,
          assignToSelf: true,
        }),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Privacy ticket updated' });
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'privacy-requests'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const data = query.data;

  return (
    <div className="space-y-6">
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <AdminStatCard label="Pending Tickets" value={data.summary.pendingCount} icon={Clock} tone="amber" />
          <AdminStatCard label="Resolved Tickets" value={data.summary.resolvedCount} icon={CheckCircle2} tone="emerald" />
          <AdminStatCard label="Consent Grants" value={data.summary.consentGrants} icon={ShieldCheck} tone="blue" />
          <AdminStatCard label="Consent Withdrawals" value={data.summary.consentWithdrawals} />
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--rc-placeholder)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference code, subject, or username..."
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
          <option value="IN_REVIEW">IN_REVIEW</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="CLOSED">CLOSED</option>
        </Select>
      </div>

      <Card className="overflow-hidden border-[var(--rc-border)]">
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rc-text-secondary)]">
              No privacy or grievance tickets found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-xs uppercase text-[var(--rc-text-secondary)]">
                  <tr>
                    <th className="px-4 py-3">Ref Code</th>
                    <th className="px-4 py-3">Subject & Category</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rc-border)]">
                  {data.items.map((ticket) => (
                    <tr key={ticket.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {ticket.referenceCode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--rc-text)]">{ticket.subject}</div>
                        <div className="text-xs text-[var(--rc-text-secondary)]">{ticket.category}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">@{ticket.user.username}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                              ? 'green'
                              : 'amber'
                          }
                        >
                          {ticket.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--rc-text-secondary)]">
                        {new Date(ticket.resolutionDueAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditing(ticket);
                            setNextStatus(ticket.status);
                            setResolutionNotes(ticket.resolutionNotes || '');
                          }}
                        >
                          Review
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

      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Ticket ${editing.referenceCode}` : 'Review Ticket'}
        maxWidth="max-w-lg"
      >
        {editing && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3">
              <p className="font-semibold text-[var(--rc-text)]">{editing.subject}</p>
              <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                {editing.description}
              </p>
            </div>
            <div>
              <Label htmlFor="privacy-status">Status</Label>
              <Select
                id="privacy-status"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}
              >
                <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
                <option value="IN_REVIEW">IN_REVIEW</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="CLOSED">CLOSED</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="privacy-notes">Resolution Notes</Label>
              <Textarea
                id="privacy-notes"
                rows={3}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Document actions taken..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={updateMutation.isPending}
                onClick={() => updateMutation.mutate({ id: editing.id })}
              >
                Save & Assign to Me
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
