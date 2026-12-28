import { useMutation, useQuery } from '@tanstack/react-query';
import type { Difficulty, GeneratedRoadmap, ResourceType } from '@roadcode/shared';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  Globe,
  ListVideo,
  Lock,
  Archive,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { RoadmapPreviewEditor } from '../../components/roadmaps/RoadmapPreviewEditor';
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
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resType, setResType] = useState<ResourceType>('YOUTUBE');
  const [resSectionId, setResSectionId] = useState('');
  const [resDescription, setResDescription] = useState('');
  const [rejectTarget, setRejectTarget] = useState<AdminRoadmapRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Computer Science');
  const [newDifficulty, setNewDifficulty] = useState<
    'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT'
  >('INTERMEDIATE');
  const [newDailyMinutes, setNewDailyMinutes] = useState(60);
  const [newVisibility, setNewVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [newFeatured, setNewFeatured] = useState(true);
  const [newDescription, setNewDescription] = useState('');
  const [newSections, setNewSections] = useState<Array<{ title: string; topicsText: string }>>([
    { title: 'Foundations', topicsText: '' },
  ]);

  // Add Public Roadmap by AI state
  const [aiCreateOpen, setAiCreateOpen] = useState(false);
  const [aiPastedRoadmap, setAiPastedRoadmap] = useState('');
  const [aiTitleHint, setAiTitleHint] = useState('');
  const [aiCategoryHint, setAiCategoryHint] = useState('');
  const [aiDifficultyHint, setAiDifficultyHint] = useState<Difficulty | ''>('');
  const [aiCreateFeatured, setAiCreateFeatured] = useState(true);
  const [aiCreateDraft, setAiCreateDraft] = useState<GeneratedRoadmap | null>(null);
  const [aiModel, setAiModel] = useState('');
  const [fileExtracting, setFileExtracting] = useState(false);

  const aiStatusQuery = useQuery({
    queryKey: ['ai', 'status'],
    queryFn: () =>
      apiRequest<{
        model: string;
        availableModels: Array<{ id: string; label: string }>;
      }>('/ai/status'),
  });

  useEffect(() => {
    if (aiStatusQuery.data?.model) {
      setAiModel((current) =>
        aiStatusQuery.data?.availableModels.some((model) => model.id === current)
          ? current
          : aiStatusQuery.data!.model,
      );
    }
  }, [aiStatusQuery.data]);

  // Edit Public Roadmap by AI state
  const [aiEditTarget, setAiEditTarget] = useState<AdminRoadmapRow | null>(null);
  const [aiEditPreset, setAiEditPreset] = useState<
    | 'CUSTOM'
    | 'ADD_MISSING_TOPICS'
    | 'SIMPLIFY_BEGINNER'
    | 'MAKE_INTERVIEW_READY'
    | 'CONDENSE_30_DAYS'
  >('CUSTOM');
  const [aiEditInstruction, setAiEditInstruction] = useState('');
  const [aiEditProposal, setAiEditProposal] = useState<{
    summary: string;
    rationale: string[];
    proposedRoadmap: GeneratedRoadmap;
  } | null>(null);

  // Edit Public Roadmap Manually state
  const [manualEditTarget, setManualEditTarget] = useState<AdminRoadmapRow | null>(null);
  const [manualEditDraft, setManualEditDraft] = useState<GeneratedRoadmap | null>(null);
  const [manualEditVisibility, setManualEditVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [manualEditFeatured, setManualEditFeatured] = useState(false);
  const [manualEditLoading, setManualEditLoading] = useState(false);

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
        resources?: Array<{
          id: string;
          sectionId: string | null;
          topicId: string | null;
          title: string;
          type: ResourceType;
          url: string | null;
          description: string;
          visibility: 'PUBLIC' | 'PRIVATE';
          verified: boolean;
        }>;
      }>(`/admin/roadmaps/${detailId}`),
    enabled: Boolean(detailId),
  });

  const addResourceMutation = useMutation({
    mutationFn: (payload: {
      title: string;
      url: string;
      type: ResourceType;
      sectionId: string | null;
      description: string;
    }) =>
      apiRequest(`/admin/roadmaps/${detailId}/resources`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Playlist / resource attached to roadmap' });
      setResTitle('');
      setResUrl('');
      setResSectionId('');
      setResDescription('');
      setResType('YOUTUBE');
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmap-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['roadmap', detailId] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Failed to add resource', description: err.message }),
  });

  const deleteResourceMutation = useMutation({
    mutationFn: (resourceId: string) =>
      apiRequest(`/admin/roadmaps/${detailId}/resources/${resourceId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Resource removed from roadmap' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmap-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['roadmap', detailId] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Failed to remove resource', description: err.message }),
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
    onError: (err) => toast({ variant: 'error', title: 'Create failed', description: err.message }),
  });

  const aiGenerateMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ draft: GeneratedRoadmap }>('/admin/roadmaps/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          pastedRoadmap: aiPastedRoadmap.trim(),
          title: aiTitleHint.trim() || undefined,
          category: aiCategoryHint.trim() || undefined,
          difficulty: aiDifficultyHint || undefined,
          model: aiModel || undefined,
        }),
      }),
    onSuccess: (data) => {
      setAiCreateDraft(data.draft);
      toast({
        variant: 'success',
        title: 'AI structured your roadmap',
        description: 'Review and edit the phases below, then save to publish.',
      });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'AI generation failed', description: err.message }),
  });

  const aiSaveMutation = useMutation({
    mutationFn: () =>
      apiRequest('/admin/roadmaps/ai/save', {
        method: 'POST',
        body: JSON.stringify({
          draft: aiCreateDraft,
          isFeatured: aiCreateFeatured,
        }),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Public AI roadmap published' });
      setAiCreateOpen(false);
      setAiPastedRoadmap('');
      setAiTitleHint('');
      setAiCategoryHint('');
      setAiDifficultyHint('');
      setAiCreateDraft(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Could not save roadmap', description: err.message }),
  });

  const aiProposeEditMutation = useMutation({
    mutationFn: () => {
      if (!aiEditTarget) throw new Error('No roadmap selected');
      return apiRequest<{
        proposal: {
          summary: string;
          rationale: string[];
          proposedRoadmap: GeneratedRoadmap;
        };
      }>(`/admin/roadmaps/${aiEditTarget.id}/ai-edit`, {
        method: 'POST',
        body: JSON.stringify({
          instruction: aiEditInstruction.trim(),
          preset: aiEditPreset,
          model: aiModel || undefined,
        }),
      });
    },
    onSuccess: (data) => {
      setAiEditProposal(data.proposal);
      toast({
        variant: 'success',
        title: 'AI edit proposal ready',
        description: 'Review the changes below before applying.',
      });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'AI edit failed', description: err.message }),
  });

  const openManualEditor = async (rm: AdminRoadmapRow) => {
    setManualEditTarget(rm);
    setManualEditDraft(null);
    setManualEditVisibility(rm.visibility);
    setManualEditFeatured(rm.isFeatured);
    setManualEditLoading(true);
    try {
      const detail = await apiRequest<{
        id: string;
        title: string;
        description: string;
        category: string;
        difficulty: Difficulty;
        targetDurationDays?: number | null;
        dailyStudyMinutes?: number | null;
        visibility: 'PUBLIC' | 'PRIVATE';
        isFeatured: boolean;
        sections: Array<{
          title: string;
          phaseLabel: string;
          description: string;
          topics: Array<{
            title: string;
            description: string;
            difficulty: Difficulty;
            priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
            estimatedMinutes: number;
            prerequisites: string[];
            learningObjectives: string[];
            subtopics: Array<{ title?: string } | string>;
            resources?: Array<{
              id: string;
              title: string;
              type: ResourceType;
              url: string | null;
              description: string;
              verified: boolean;
            }>;
          }>;
        }>;
      }>(`/admin/roadmaps/${rm.id}`);

      setManualEditVisibility(detail.visibility);
      setManualEditFeatured(detail.isFeatured);
      setManualEditDraft({
        title: detail.title,
        description: detail.description || '',
        category: detail.category,
        difficulty: detail.difficulty,
        targetDurationDays: detail.targetDurationDays ?? 60,
        dailyStudyMinutes: detail.dailyStudyMinutes ?? 90,
        sections:
          detail.sections.length > 0
            ? detail.sections.map((sec, sIdx) => ({
                title: sec.title,
                phaseLabel: sec.phaseLabel || `Phase ${sIdx + 1}`,
                description: sec.description || '',
                topics:
                  sec.topics.length > 0
                    ? sec.topics.map((top) => ({
                        title: top.title,
                        description: top.description || '',
                        difficulty: top.difficulty || detail.difficulty,
                        priority: top.priority || 'MEDIUM',
                        estimatedMinutes: Math.max(10, top.estimatedMinutes || 60),
                        prerequisites: Array.isArray(top.prerequisites) ? top.prerequisites : [],
                        learningObjectives: Array.isArray(top.learningObjectives)
                          ? top.learningObjectives
                          : [],
                        subtopics: Array.isArray(top.subtopics)
                          ? top.subtopics
                              .map((st) => (typeof st === 'string' ? st : st.title || ''))
                              .filter(Boolean)
                          : [],
                        recommendedResources: Array.isArray(top.resources)
                          ? top.resources
                              .filter((r) => Boolean(r.url))
                              .map((r) => ({
                                title: r.title,
                                type: r.type,
                                url: r.url ?? '',
                                description: r.description || '',
                                verified: r.verified,
                              }))
                          : [],
                      }))
                    : [
                        {
                          title: 'New Topic',
                          description: '',
                          difficulty: detail.difficulty,
                          priority: 'MEDIUM' as const,
                          estimatedMinutes: 60,
                          prerequisites: [],
                          learningObjectives: [],
                          subtopics: [],
                          recommendedResources: [],
                        },
                      ],
              }))
            : [
                {
                  title: 'Phase 1',
                  phaseLabel: 'Phase 1',
                  description: '',
                  topics: [
                    {
                      title: 'New Topic',
                      description: '',
                      difficulty: detail.difficulty,
                      priority: 'MEDIUM' as const,
                      estimatedMinutes: 60,
                      prerequisites: [],
                      learningObjectives: [],
                      subtopics: [],
                      recommendedResources: [],
                    },
                  ],
                },
              ],
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to load roadmap',
        description: err instanceof Error ? err.message : 'Unable to load roadmap details.',
      });
      setManualEditTarget(null);
    } finally {
      setManualEditLoading(false);
    }
  };

  const manualEditMutation = useMutation({
    mutationFn: () => {
      if (!manualEditTarget || !manualEditDraft) {
        throw new Error('No roadmap loaded to save');
      }
      return apiRequest(`/admin/roadmaps/${manualEditTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          roadmap: manualEditDraft,
          visibility: manualEditVisibility,
          isFeatured: manualEditFeatured,
        }),
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Public roadmap updated' });
      setManualEditTarget(null);
      setManualEditDraft(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['public-roadmaps'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const aiApplyEditMutation = useMutation({
    mutationFn: () => {
      if (!aiEditTarget || !aiEditProposal) throw new Error('No proposal to apply');
      return apiRequest(`/admin/roadmaps/${aiEditTarget.id}/ai-edit`, {
        method: 'PUT',
        body: JSON.stringify({
          proposedRoadmap: aiEditProposal.proposedRoadmap,
        }),
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Roadmap updated with AI' });
      setAiEditTarget(null);
      setAiEditInstruction('');
      setAiEditPreset('CUSTOM');
      setAiEditProposal(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'roadmap-detail'] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Could not apply AI edits', description: err.message }),
  });

  const items = query.data?.items || [];
  const pagination = query.data?.pagination;
  const availableAiModels = aiStatusQuery.data?.availableModels ?? [];

  const handleAiRoadmapFile = async (file?: File) => {
    if (!file) return;
    const extension = file.name.toLowerCase().split('.').pop();
    try {
      setFileExtracting(true);
      if (extension === 'md' || extension === 'txt') {
        setAiPastedRoadmap(await file.text());
      } else if (extension === 'pdf' || extension === 'docx') {
        const formData = new FormData();
        formData.append('file', file);
        const result = await apiRequest<{ text: string }>('/admin/roadmaps/ai/extract', {
          method: 'POST',
          body: formData,
        });
        setAiPastedRoadmap(result.text);
      } else {
        throw new Error('Choose a .md, .txt, .pdf, or .docx file.');
      }
      toast({
        variant: 'success',
        title: 'Roadmap text loaded',
        description: 'Review the extracted text before generating the roadmap.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not read roadmap file',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setFileExtracting(false);
    }
  };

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
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setAiCreateOpen(true)}>
            <Sparkles className="h-4 w-4 text-[var(--rc-primary)]" />
            Add by AI
          </Button>
          <Button type="button" variant="gradient" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Public Roadmap
          </Button>
        </div>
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
            <div className="p-8 text-center text-sm text-[var(--rc-text-secondary)]">No roadmaps found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-xs uppercase text-[var(--rc-text-secondary)]">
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
                <tbody className="divide-y divide-[var(--rc-border)]">
                  {items.map((rm) => (
                    <tr key={rm.id} className="hover:bg-[var(--rc-bg-secondary)]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-semibold text-[var(--rc-text)]">
                          <span>{rm.title}</span>
                          {rm.isFeatured && <Badge variant="amber">Featured</Badge>}
                        </div>
                        <div className="text-xs text-[var(--rc-text-secondary)]">{rm.category}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">@{rm.creator.username}</td>
                      <td className="px-4 py-3">
                        <Badge variant={rm.visibility === 'PUBLIC' ? 'blue' : 'slate'}>
                          {rm.visibility}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--rc-text-secondary)]">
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
                            variant="ghost"
                            onClick={() => setDetailId(rm.id)}
                            title="Manage playlists & resources"
                          >
                            <ListVideo className="h-3.5 w-3.5 text-[var(--rc-danger-text)]" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void openManualEditor(rm)}
                            title="Edit roadmap manually"
                          >
                            <Pencil className="h-3.5 w-3.5 text-[var(--rc-text)]" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAiEditTarget(rm);
                              setAiEditInstruction('');
                              setAiEditPreset('CUSTOM');
                              setAiEditProposal(null);
                            }}
                            title="Edit roadmap with AI"
                          >
                            <Wand2 className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: rm.id,
                                payload: {
                                  status: rm.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED',
                                },
                              })
                            }
                            title={rm.status === 'ARCHIVED' ? 'Restore roadmap' : 'Archive roadmap'}
                          >
                            <Archive className="h-3.5 w-3.5" />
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
                              className={`h-3.5 w-3.5 ${rm.isFeatured ? 'fill-[var(--rc-warning)] text-[var(--rc-warning)]' : ''}`}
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
                              <Globe className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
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
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--rc-success-text)]" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRejectTarget(rm)}
                            title="Reject with reason"
                          >
                            <XCircle className="h-3.5 w-3.5 text-[var(--rc-danger-text)]" />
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
              <h3 className="text-lg font-bold text-[var(--rc-text)]">{detailQuery.data.title}</h3>
              <p className="mt-1 text-[var(--rc-text-secondary)]">
                {detailQuery.data.description}
              </p>
              <p className="mt-2 text-xs text-[var(--rc-text-secondary)]">
                Creator: @{detailQuery.data.user.username} · Category: {detailQuery.data.category} ·
                Clones: {detailQuery.data.cloneCount}
              </p>
            </div>
            <div className="max-h-56 space-y-2 overflow-y-auto">
              {detailQuery.data.sections.map((sec) => (
                <div
                  key={sec.id}
                  className="rounded-lg border border-[var(--rc-border)] p-3"
                >
                  <p className="font-semibold text-[var(--rc-text)]">
                    {sec.phaseLabel ? `${sec.phaseLabel}: ` : ''}
                    {sec.title}
                  </p>
                  <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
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

            <div className="space-y-3 border-t border-[var(--rc-border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListVideo className="h-4 w-4 text-[var(--rc-danger-text)]" />
                  <h4 className="text-sm font-bold text-[var(--rc-text)]">Playlists &amp; Resources</h4>
                </div>
                <span className="text-[11px] text-[var(--rc-text-secondary)]">
                  Inherits roadmap visibility ({detailQuery.data.visibility}) · Verified
                </span>
              </div>

              <form
                className="space-y-2.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!resTitle.trim() || !resUrl.trim()) return;
                  addResourceMutation.mutate({
                    title: resTitle.trim(),
                    url: resUrl.trim(),
                    type: resType,
                    sectionId: resSectionId || null,
                    description: resDescription.trim(),
                  });
                }}
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="admin-rm-res-title" className="text-xs">
                      Title
                    </Label>
                    <Input
                      id="admin-rm-res-title"
                      required
                      value={resTitle}
                      onChange={(e) => setResTitle(e.target.value)}
                      placeholder="e.g. EN: Complete DSA Playlist"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="admin-rm-res-type" className="text-xs">
                      Type
                    </Label>
                    <Select
                      id="admin-rm-res-type"
                      value={resType}
                      onChange={(e) => setResType(e.target.value as ResourceType)}
                    >
                      <option value="YOUTUBE">YOUTUBE</option>
                      <option value="COURSE">COURSE</option>
                      <option value="DOCUMENTATION">DOCUMENTATION</option>
                      <option value="ARTICLE">ARTICLE</option>
                      <option value="GITHUB">GITHUB</option>
                      <option value="BOOK">BOOK</option>
                      <option value="OTHER">OTHER</option>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="admin-rm-res-url" className="text-xs">
                      Playlist / Resource URL
                    </Label>
                    <Input
                      id="admin-rm-res-url"
                      type="url"
                      required
                      value={resUrl}
                      onChange={(e) => setResUrl(e.target.value)}
                      placeholder="https://www.youtube.com/playlist?list=..."
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="admin-rm-res-section" className="text-xs">
                      Attach to Phase (optional)
                    </Label>
                    <Select
                      id="admin-rm-res-section"
                      value={resSectionId}
                      onChange={(e) => setResSectionId(e.target.value)}
                    >
                      <option value="">Entire roadmap</option>
                      {detailQuery.data.sections.map((sec) => (
                        <option key={sec.id} value={sec.id}>
                          {sec.phaseLabel ? `${sec.phaseLabel}: ` : ''}
                          {sec.title}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="admin-rm-res-desc" className="text-xs">
                    Description (optional)
                  </Label>
                  <Input
                    id="admin-rm-res-desc"
                    value={resDescription}
                    onChange={(e) => setResDescription(e.target.value)}
                    placeholder="Short note about this playlist or resource"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    variant="gradient"
                    disabled={
                      addResourceMutation.isPending || !resTitle.trim() || !resUrl.trim()
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {addResourceMutation.isPending ? 'Adding...' : 'Add Playlist / Resource'}
                  </Button>
                </div>
              </form>

              {(detailQuery.data.resources ?? []).length === 0 ? (
                <p className="py-2 text-center text-xs text-[var(--rc-text-secondary)]">
                  No playlists or resources attached to this roadmap yet.
                </p>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto">
                  {(detailQuery.data.resources ?? []).map((res) => {
                    const sec = res.sectionId
                      ? detailQuery.data?.sections.find((s) => s.id === res.sectionId)
                      : null;
                    return (
                      <div
                        key={res.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--rc-border)] p-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-[var(--rc-text)]">{res.title}</p>
                            <Badge variant={res.type === 'YOUTUBE' ? 'red' : 'slate'}>
                              {res.type}
                            </Badge>
                            <Badge variant={res.visibility === 'PUBLIC' ? 'green' : 'slate'}>
                              {res.visibility}
                            </Badge>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-[var(--rc-text-secondary)]">
                            {sec
                              ? `${sec.phaseLabel ? `${sec.phaseLabel}: ` : ''}${sec.title}`
                              : res.topicId
                                ? 'Topic-level resource'
                                : 'Entire roadmap'}
                            {res.url ? ` · ${res.url}` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {res.url && getSafeUrl(res.url, true) && (
                            <a
                              href={getSafeUrl(res.url, true)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open link"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Remove resource"
                            disabled={deleteResourceMutation.isPending}
                            onClick={() => deleteResourceMutation.mutate(res.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[var(--rc-danger-text)]" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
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
                  className="space-y-2 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3"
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
                        onClick={() => setNewSections((prev) => prev.filter((_, i) => i !== idx))}
                        title="Remove phase"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--rc-danger-text)]" />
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

          <label className="flex items-center gap-2 text-sm text-[var(--rc-text)]">
            <input
              type="checkbox"
              checked={newFeatured}
              onChange={(e) => setNewFeatured(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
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

      <Dialog
        open={aiCreateOpen}
        onClose={() => {
          setAiCreateOpen(false);
          setAiCreateDraft(null);
        }}
        title="Add Public Roadmap with AI"
        maxWidth="max-w-4xl"
      >
        {!aiCreateDraft ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              aiGenerateMutation.mutate();
            }}
            className="space-y-4"
          >
            <p className="text-xs text-[var(--rc-text-secondary)]">
              Paste your roadmap outline, markdown, syllabus, or topic list below. AI will structure
              it into phases and topics and publish it directly as a{' '}
              <strong>Public Approved</strong> roadmap.
            </p>
            <div>
              <Label htmlFor="ai-paste-roadmap">Paste Your Roadmap *</Label>
              <Input
                type="file"
                accept=".md,.txt,.pdf,.docx,text/markdown,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                disabled={fileExtracting}
                onChange={(event) => {
                  void handleAiRoadmapFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
                aria-label="Upload roadmap file"
                className="my-2"
              />
              <p className="mb-1 text-xs text-[var(--rc-text-secondary)]">
                Optional upload: Markdown/text files are read locally; PDF and DOCX files are
                extracted securely on the server (10 MB max).
              </p>
              <Textarea
                id="ai-paste-roadmap"
                rows={8}
                required
                maxLength={30000}
                value={aiPastedRoadmap}
                onChange={(e) => setAiPastedRoadmap(e.target.value)}
                placeholder={`Paste your roadmap here (e.g.:\nPhase 1: Foundations\n- Big-O & Complexity\n- Arrays & Hashing\nPhase 2: Trees & Graphs\n- BFS/DFS, Dijkstra...)`}
              />
              <p className="mt-1 text-right text-xs text-[var(--rc-text-secondary)]">
                {aiPastedRoadmap.length.toLocaleString()} / 30,000 characters
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="ai-rm-title">Title Hint (optional)</Label>
                <Input
                  id="ai-rm-title"
                  value={aiTitleHint}
                  onChange={(e) => setAiTitleHint(e.target.value)}
                  placeholder="e.g. Complete Backend Track"
                />
              </div>
              {availableAiModels.length > 1 && (
                <div>
                  <Label htmlFor="ai-roadmap-model">AI Model</Label>
                  <Select
                    id="ai-roadmap-model"
                    value={aiModel}
                    onChange={(event) => setAiModel(event.target.value)}
                  >
                    {availableAiModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.label}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div>
                <Label htmlFor="ai-rm-cat">Category Hint (optional)</Label>
                <Input
                  id="ai-rm-cat"
                  value={aiCategoryHint}
                  onChange={(e) => setAiCategoryHint(e.target.value)}
                  placeholder="e.g. Backend Engineering"
                />
              </div>
              <div>
                <Label htmlFor="ai-rm-diff">Difficulty (optional)</Label>
                <Select
                  id="ai-rm-diff"
                  value={aiDifficultyHint}
                  onChange={(e) => setAiDifficultyHint(e.target.value as Difficulty | '')}
                >
                  <option value="">Auto-detect</option>
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="EXPERT">Expert</option>
                </Select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-[var(--rc-text)]">
              <input
                type="checkbox"
                checked={aiCreateFeatured}
                onChange={(e) => setAiCreateFeatured(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
              />
              <span>Feature this public roadmap first for learners</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAiCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="gradient"
                loading={aiGenerateMutation.isPending}
                disabled={
                  fileExtracting ||
                  aiPastedRoadmap.trim().length < 10 ||
                  aiPastedRoadmap.length > 30000
                }
              >
                <Sparkles className="h-4 w-4" />
                Structure with AI
              </Button>
            </div>
          </form>
        ) : (
          <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
            <RoadmapPreviewEditor
              draft={aiCreateDraft}
              onChange={setAiCreateDraft}
              onSave={() => aiSaveMutation.mutate()}
              onRegenerate={() => aiGenerateMutation.mutate()}
              onCancel={() => setAiCreateDraft(null)}
              saving={aiSaveMutation.isPending}
              regenerating={aiGenerateMutation.isPending}
            />
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(manualEditTarget)}
        onClose={() => {
          setManualEditTarget(null);
          setManualEditDraft(null);
        }}
        title={manualEditTarget ? `Edit "${manualEditTarget.title}" Manually` : 'Edit Roadmap Manually'}
        description="Directly edit the roadmap title, description, difficulty, phases, and topics."
        maxWidth="max-w-4xl"
      >
        {manualEditLoading ? (
          <div className="space-y-3 py-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : manualEditDraft ? (
          <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 sm:grid-cols-3">
              <div>
                <Label htmlFor="manual-edit-difficulty">Difficulty</Label>
                <Select
                  id="manual-edit-difficulty"
                  value={manualEditDraft.difficulty}
                  onChange={(e) =>
                    setManualEditDraft({
                      ...manualEditDraft,
                      difficulty: e.target.value as Difficulty,
                    })
                  }
                >
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="EXPERT">Expert</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="manual-edit-visibility">Visibility</Label>
                <Select
                  id="manual-edit-visibility"
                  value={manualEditVisibility}
                  onChange={(e) =>
                    setManualEditVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')
                  }
                >
                  <option value="PUBLIC">PUBLIC</option>
                  <option value="PRIVATE">PRIVATE</option>
                </Select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--rc-text)]">
                  <input
                    type="checkbox"
                    checked={manualEditFeatured}
                    onChange={(e) => setManualEditFeatured(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)]"
                  />
                  Featured on public catalog
                </label>
              </div>
            </div>
            <RoadmapPreviewEditor
              draft={manualEditDraft}
              onChange={setManualEditDraft}
              onSave={() => manualEditMutation.mutate()}
              onCancel={() => {
                setManualEditTarget(null);
                setManualEditDraft(null);
              }}
              saving={manualEditMutation.isPending}
              badgeLabel="Manual Editor — Unsaved Changes"
            />
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(aiEditTarget)}
        onClose={() => {
          setAiEditTarget(null);
          setAiEditProposal(null);
        }}
        title={aiEditTarget ? `Edit "${aiEditTarget.title}" with AI` : 'Edit Roadmap with AI'}
        maxWidth="max-w-4xl"
      >
        {aiEditTarget && !aiEditProposal ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              aiProposeEditMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--rc-text-secondary)]">
              <Badge variant={aiEditTarget.visibility === 'PUBLIC' ? 'blue' : 'slate'}>
                {aiEditTarget.visibility}
              </Badge>
              <span>{aiEditTarget.phaseCount} phases</span>
              <span>·</span>
              <span>{aiEditTarget.topicCount} topics</span>
            </div>
            <div>
              <Label htmlFor="ai-edit-preset">Edit Goal Preset</Label>
              <Select
                id="ai-edit-preset"
                value={aiEditPreset}
                onChange={(e) => setAiEditPreset(e.target.value as typeof aiEditPreset)}
              >
                <option value="CUSTOM">Custom Instruction / Paste New Topics</option>
                <option value="ADD_MISSING_TOPICS">Add Missing Industry Topics</option>
                <option value="SIMPLIFY_BEGINNER">Make More Beginner-Friendly</option>
                <option value="MAKE_INTERVIEW_READY">Make Interview-Ready</option>
                <option value="CONDENSE_30_DAYS">Condense for 30-Day Sprint</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="ai-edit-instruction">Instruction or Pasted Updates *</Label>
              <Textarea
                id="ai-edit-instruction"
                rows={6}
                required
                value={aiEditInstruction}
                onChange={(e) => setAiEditInstruction(e.target.value)}
                placeholder="Describe what to change, or paste additional phases/topics to merge into this public roadmap..."
              />
            </div>
            {availableAiModels.length > 1 && (
              <div>
                <Label htmlFor="ai-roadmap-edit-model">AI Model</Label>
                <Select
                  id="ai-roadmap-edit-model"
                  value={aiModel}
                  onChange={(event) => setAiModel(event.target.value)}
                >
                  {availableAiModels.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAiEditTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="gradient"
                loading={aiProposeEditMutation.isPending}
                disabled={aiEditInstruction.trim().length < 4}
              >
                <Wand2 className="h-4 w-4" />
                Generate AI Edit
              </Button>
            </div>
          </form>
        ) : aiEditTarget && aiEditProposal ? (
          <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
            <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] p-3.5 text-xs">
              <p className="font-semibold text-[var(--rc-text)]">
                AI Summary: {aiEditProposal.summary}
              </p>
              {aiEditProposal.rationale.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[var(--rc-text-secondary)]">
                  {aiEditProposal.rationale.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
            <RoadmapPreviewEditor
              draft={aiEditProposal.proposedRoadmap}
              onChange={(next) =>
                setAiEditProposal((prev) => (prev ? { ...prev, proposedRoadmap: next } : prev))
              }
              onSave={() => aiApplyEditMutation.mutate()}
              onRegenerate={() => aiProposeEditMutation.mutate()}
              onCancel={() => setAiEditProposal(null)}
              saving={aiApplyEditMutation.isPending}
              regenerating={aiProposeEditMutation.isPending}
            />
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
