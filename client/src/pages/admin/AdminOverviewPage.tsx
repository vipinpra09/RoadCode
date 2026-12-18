import type { AdminDateRange } from '@roadcode/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Copy,
  Flag,
  Globe,
  Lock,
  Map as MapIcon,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminStatCard } from '../../components/admin/AdminStatCard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Skeleton } from '../../components/ui/skeleton';
import { apiRequest } from '../../lib/api';
import { cn } from '../../lib/utils';

interface AdminOverviewResponse {
  range: AdminDateRange;
  kpis: {
    totalUsers: number;
    activeUsers: number;
    newRegistrations: number;
    totalRoadmaps: number;
    publicRoadmaps: number;
    privateRoadmaps: number;
    totalRoadmapClones: number;
    completedTopics: number;
    aiRequests: number;
    aiErrors: number;
    reportedContent: number;
    pendingGrievances: number;
  };
  trends: Array<{
    date: string;
    registrations: number;
    roadmapsCreated: number;
    aiSuccess: number;
    aiFailed: number;
    activeLearners: number;
  }>;
  notes: {
    dailyActiveUsersSource: string;
  };
}

const RANGES: Array<{ value: AdminDateRange; label: string }> = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];

export function AdminOverviewPage() {
  const [range, setRange] = useState<AdminDateRange>('30d');

  const query = useQuery({
    queryKey: ['admin', 'dashboard', range],
    queryFn: () => apiRequest<AdminOverviewResponse>(`/admin/dashboard?range=${range}`),
  });

  const data = query.data;

  const visibilityPie = data
    ? [
        { name: 'Public', value: data.kpis.publicRoadmaps, color: '#2563EB' },
        { name: 'Private', value: data.kpis.privateRoadmaps, color: '#64748B' },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900 dark:text-white">Platform Overview</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time database-backed metrics across users, roadmaps, AI, and governance.
          </p>
        </div>

        <div className="flex flex-wrap rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0F172A]">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRange(r.value)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-semibold transition',
                range === r.value
                  ? 'bg-navy-900 text-white dark:bg-blue-600'
                  : 'text-slate-600 hover:text-navy-900 dark:text-slate-300',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : query.isError || !data ? (
        <Card>
          <CardContent className="p-6 text-sm text-red-600">
            Failed to load platform overview metrics.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AdminStatCard label="Total Users" value={data.kpis.totalUsers} icon={Users} tone="blue" />
            <AdminStatCard label="Active Users" value={data.kpis.activeUsers} icon={Activity} tone="emerald" />
            <AdminStatCard label="New Registrations" value={data.kpis.newRegistrations} icon={UserPlus} tone="blue" />
            <AdminStatCard label="Total Roadmaps" value={data.kpis.totalRoadmaps} icon={MapIcon} />
            <AdminStatCard label="Public Roadmaps" value={data.kpis.publicRoadmaps} icon={Globe} tone="blue" />
            <AdminStatCard label="Private Roadmaps" value={data.kpis.privateRoadmaps} icon={Lock} />
            <AdminStatCard label="Roadmap Clones" value={data.kpis.totalRoadmapClones} icon={Copy} tone="emerald" />
            <AdminStatCard label="Completed Topics" value={data.kpis.completedTopics} icon={BookOpenCheck} tone="emerald" />
            <AdminStatCard label="AI Requests" value={data.kpis.aiRequests} icon={CheckCircle2} tone="blue" />
            <AdminStatCard
              label="AI Errors"
              value={data.kpis.aiErrors}
              icon={AlertTriangle}
              tone={data.kpis.aiErrors > 0 ? 'red' : 'default'}
            />
            <AdminStatCard
              label="Reported Content"
              value={data.kpis.reportedContent}
              icon={Flag}
              tone={data.kpis.reportedContent > 0 ? 'amber' : 'default'}
            />
            <AdminStatCard
              label="Pending Grievances"
              value={data.kpis.pendingGrievances}
              icon={ShieldAlert}
              tone={data.kpis.pendingGrievances > 0 ? 'amber' : 'default'}
            />
          </div>

          {/* Trend Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200/90 dark:border-slate-800">
              <CardHeader>
                <CardTitle>Registrations & Active Learners</CardTitle>
                <CardDescription>{data.notes.dailyActiveUsersSource}</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="registrations"
                      name="Registrations"
                      stroke="#2563EB"
                      fill="#2563EB"
                      fillOpacity={0.15}
                    />
                    <Area
                      type="monotone"
                      dataKey="activeLearners"
                      name="Active Learners (Study Sessions)"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.12}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200/90 dark:border-slate-800">
              <CardHeader>
                <CardTitle>Roadmap Creation & AI Requests</CardTitle>
                <CardDescription>Daily roadmap creation and AI call outcomes</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="roadmapsCreated" name="Roadmaps Created" fill="#1E293B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="aiSuccess" name="AI Success" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="aiFailed" name="AI Failed" fill="#EF4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200/90 dark:border-slate-800">
            <CardHeader>
              <CardTitle>Public vs Private Roadmaps</CardTitle>
              <CardDescription>Distribution across all stored roadmaps</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-6 sm:flex-row">
              <div className="h-52 w-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={visibilityPie}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {visibilityPie.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-blue-600" />
                  <span className="font-medium">Public Roadmaps:</span>
                  <span className="font-bold">{data.kpis.publicRoadmaps}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-slate-500" />
                  <span className="font-medium">Private Roadmaps:</span>
                  <span className="font-bold">{data.kpis.privateRoadmaps}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
