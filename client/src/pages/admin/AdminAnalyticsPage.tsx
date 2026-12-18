import type { AdminDateRange } from '@roadcode/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminStatCard } from '../../components/admin/AdminStatCard';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Select } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { apiRequest } from '../../lib/api';

interface AdminAnalyticsResponse {
  range: AdminDateRange;
  userAnalytics: {
    totalUsers: number;
    newRegistrations: number;
    activeUsers: number;
    retentionStatus: string;
    retentionNote: string;
  };
  learningAnalytics: {
    totalRoadmaps: number;
    roadmapsCreatedInRange: number;
    totalTopics: number;
    completedTopicsInRange: number;
    completionDistribution: Array<{ bucket: string; count: number }>;
    topPublicRoadmaps: Array<{
      id: string;
      title: string;
      category: string;
      topicCount: number;
      cloneCount: number;
    }>;
    popularCategories: Array<{ category: string; count: number }>;
  };
  engagementAnalytics: {
    studySessionsInRange: number;
    clonesInRange: number;
  };
  aiAnalytics: {
    totalRequests: number;
    successRatePct: number;
    featureDistribution: Array<{ feature: string; count: number }>;
  };
}

export function AdminAnalyticsPage() {
  const [range, setRange] = useState<AdminDateRange>('30d');

  const query = useQuery({
    queryKey: ['admin', 'analytics', range],
    queryFn: () => apiRequest<AdminAnalyticsResponse>(`/admin/analytics?range=${range}`),
  });

  const data = query.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900 dark:text-white">Platform Analytics</h2>
          <p className="text-sm text-slate-500">
            Platform-wide aggregations across learning, engagement, categories, and AI usage.
          </p>
        </div>
        <Select
          value={range}
          onChange={(e) => setRange(e.target.value as AdminDateRange)}
          className="w-44"
        >
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
          <option value="all">All time</option>
        </Select>
      </div>

      {query.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : !data ? (
        <Card>
          <CardContent className="p-6 text-sm text-red-600">
            Failed to load platform analytics.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AdminStatCard label="Total Users" value={data.userAnalytics.totalUsers} />
            <AdminStatCard label="New Users (Range)" value={data.userAnalytics.newRegistrations} tone="blue" />
            <AdminStatCard label="Study Sessions (Range)" value={data.engagementAnalytics.studySessionsInRange} tone="emerald" />
            <AdminStatCard label="Clones (Range)" value={data.engagementAnalytics.clonesInRange} tone="blue" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle>Roadmap Completion Distribution</CardTitle>
                <CardDescription>Percentage of topics completed per roadmap</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.learningAnalytics.completionDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Roadmaps" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle>Popular Categories</CardTitle>
                <CardDescription>Top roadmap categories across the platform</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.learningAnalytics.popularCategories}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Roadmaps" fill="#1E293B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle>Top Public Roadmaps by Clones</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {data.learningAnalytics.topPublicRoadmaps.map((rm) => (
                  <div
                    key={rm.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{rm.title}</p>
                      <p className="text-xs text-slate-500">
                        {rm.category} · {rm.topicCount} topics
                      </p>
                    </div>
                    <Badge variant="blue">{rm.cloneCount} clones</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle>AI & Retention Notes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                  <span>AI Success Rate</span>
                  <Badge variant="green">{data.aiAnalytics.successRatePct}%</Badge>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
                  <strong>Retention Status: {data.userAnalytics.retentionStatus}</strong>
                  <p className="mt-1">{data.userAnalytics.retentionNote}</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
