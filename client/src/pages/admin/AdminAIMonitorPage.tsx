import type { AdminDateRange } from '@roadcode/shared';
import { useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, CheckCircle2, Clock, Coins } from 'lucide-react';
import { useState } from 'react';
import { AdminStatCard } from '../../components/admin/AdminStatCard';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Select } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { apiRequest } from '../../lib/api';

interface AiMonitorResponse {
  range: AdminDateRange;
  summary: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    errorRatePct: number;
    avgLatencyMs: number;
    measuredTotalTokens: number | null;
    estimatedCostUsd: number | null;
    costNote: string;
  };
  byFeature: Array<{ feature: string; total: number; success: number; failed: number }>;
  byModel: Array<{ model: string; total: number; success: number; failed: number }>;
  recentErrors: Array<{
    id: string;
    feature: string;
    model: string;
    errorCode: string | null;
    errorMessage: string | null;
    createdAt: string;
  }>;
  items: Array<{
    id: string;
    feature: string;
    provider: string;
    model: string;
    success: boolean;
    latencyMs: number;
    totalTokens: number | null;
    errorCode: string | null;
    createdAt: string;
    user: { id: string; username: string } | null;
  }>;
}

export function AdminAIMonitorPage() {
  const [range, setRange] = useState<AdminDateRange>('30d');
  const [feature, setFeature] = useState('ALL');
  const [success, setSuccess] = useState('ALL');

  const query = useQuery({
    queryKey: ['admin', 'ai-monitor', range, feature, success],
    queryFn: () => {
      const params = new URLSearchParams({ range });
      if (feature !== 'ALL') params.set('feature', feature);
      if (success !== 'ALL') params.set('success', success);
      return apiRequest<AiMonitorResponse>(`/admin/ai-monitor?${params.toString()}`);
    },
  });

  const data = query.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
        <Select
          value={range}
          onChange={(e) => setRange(e.target.value as AdminDateRange)}
          className="w-40"
        >
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
          <option value="all">All time</option>
        </Select>
        <Select value={feature} onChange={(e) => setFeature(e.target.value)} className="w-56">
          <option value="ALL">All AI Features</option>
          <option value="ai_learning_mentor">AI Learning Mentor</option>
          <option value="ai_structured_generation">AI Structured Generation</option>
          <option value="ai_assistant">AI Assistant</option>
        </Select>
        <Select value={success} onChange={(e) => setSuccess(e.target.value)} className="w-40">
          <option value="ALL">All Outcomes</option>
          <option value="true">Success Only</option>
          <option value="false">Errors Only</option>
        </Select>
      </div>

      {query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : !data ? (
        <Card>
          <CardContent className="p-6 text-sm text-red-600">Failed to load AI telemetry.</CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <AdminStatCard label="Total Requests" value={data.summary.totalRequests} icon={Activity} tone="blue" />
            <AdminStatCard label="Successful" value={data.summary.successfulRequests} icon={CheckCircle2} tone="emerald" />
            <AdminStatCard
              label="Failed / Error Rate"
              value={`${data.summary.failedRequests} (${data.summary.errorRatePct}%)`}
              icon={AlertTriangle}
              tone={data.summary.failedRequests > 0 ? 'red' : 'default'}
            />
            <AdminStatCard label="Avg Latency" value={`${data.summary.avgLatencyMs} ms`} icon={Clock} />
            <AdminStatCard
              label="Measured Cost"
              value={
                data.summary.estimatedCostUsd !== null
                  ? `$${data.summary.estimatedCostUsd}`
                  : 'Unavailable'
              }
              sublabel={
                data.summary.measuredTotalTokens !== null
                  ? `${data.summary.measuredTotalTokens.toLocaleString()} tokens`
                  : 'No token metadata yet'
              }
              icon={Coins}
            />
          </div>

          <p className="text-xs text-slate-500">{data.summary.costNote}</p>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle>Usage by Feature</CardTitle>
                <CardDescription>Breakdown across instrumented AI endpoints</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {data.byFeature.length === 0 ? (
                  <p className="text-slate-500">No AI requests recorded in this range.</p>
                ) : (
                  data.byFeature.map((f) => (
                    <div
                      key={f.feature}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                    >
                      <span className="font-mono text-xs font-semibold">{f.feature}</span>
                      <div className="flex gap-2">
                        <Badge variant="green">{f.success} ok</Badge>
                        {f.failed > 0 && <Badge variant="red">{f.failed} err</Badge>}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle>Recent Error Diagnostics</CardTitle>
                <CardDescription>Safe error codes without secrets or raw prompts</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {data.recentErrors.length === 0 ? (
                  <p className="text-slate-500">No AI errors recorded in this range.</p>
                ) : (
                  data.recentErrors.slice(0, 6).map((err) => (
                    <div
                      key={err.id}
                      className="rounded-lg border border-red-200 bg-red-50/50 px-3 py-2 dark:border-red-900/50 dark:bg-red-950/20"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-red-700 dark:text-red-300">
                          {err.errorCode || 'AI_ERROR'} · {err.model}
                        </span>
                        <span className="text-slate-500">
                          {new Date(err.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {err.errorMessage || 'Provider error'}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle>Recent AI Requests</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {data.items.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">No requests logged yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
                      <tr>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Feature</th>
                        <th className="px-4 py-3">Model</th>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">Latency</th>
                        <th className="px-4 py-3">Tokens</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-2.5 text-xs text-slate-500">
                            {new Date(item.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs">{item.feature}</td>
                          <td className="px-4 py-2.5 text-xs">{item.model}</td>
                          <td className="px-4 py-2.5 font-mono text-xs">
                            {item.user ? `@${item.user.username}` : 'system'}
                          </td>
                          <td className="px-4 py-2.5 text-xs">{item.latencyMs} ms</td>
                          <td className="px-4 py-2.5 text-xs">
                            {item.totalTokens !== null ? item.totalTokens : '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge variant={item.success ? 'green' : 'red'}>
                              {item.success ? 'SUCCESS' : item.errorCode || 'FAILED'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
