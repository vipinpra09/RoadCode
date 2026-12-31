import { useMutation, useQuery } from '@tanstack/react-query';
import type { Difficulty, GeneratedRoadmap, ResourceType } from '@roadcode/shared';
import {
  AlertTriangle,
  BarChart2,
  BookmarkPlus,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RoadmapPreviewEditor } from '../components/roadmaps/RoadmapPreviewEditor';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { MarkdownRenderer } from '../components/ui/markdown-renderer';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { RESOURCE_TYPE_LABELS, cn, getSafeUrl } from '../lib/utils';

type AiTab =
  | 'generate'
  | 'improve'
  | 'analyst'
  | 'planner'
  | 'quiz'
  | 'mentor'
  | 'resources';

const tabs: Array<{ id: AiTab; label: string; shortDesc: string; icon: typeof Sparkles }> = [
  { id: 'generate', label: 'Roadmap Generator', shortDesc: 'Prompt to curriculum', icon: Sparkles },
  { id: 'improve', label: 'Roadmap Improver', shortDesc: 'Upgrade existing paths', icon: Wand2 },
  { id: 'analyst', label: 'Progress Analyst', shortDesc: 'Real-data insights', icon: BarChart2 },
  { id: 'planner', label: 'Plan Generator', shortDesc: 'Plan your study', icon: CalendarClock },
  { id: 'quiz', label: 'Knowledge Tester', shortDesc: 'Adaptive quizzes', icon: BookOpen },
  { id: 'mentor', label: 'Learning Mentor', shortDesc: 'Context-aware chat', icon: MessageSquare },
  { id: 'resources', label: 'Resource Finder', shortDesc: 'Web search links', icon: Search },
];

const GENERATOR_PRESETS = [
  {
    label: 'Full-Stack TypeScript',
    subject: 'Full-Stack Web Development',
    goal: 'Senior Full-Stack Engineer',
    tech: 'TypeScript, React, Node.js, PostgreSQL',
    prompt:
      'Build a practical Full-Stack TypeScript roadmap covering React, Node.js APIs, PostgreSQL schema design, testing, and production deployment.',
  },
  {
    label: 'System Design',
    subject: 'Distributed Systems',
    goal: 'Staff Backend Engineer',
    tech: 'Redis, Kafka, PostgreSQL, Docker',
    prompt:
      'Create a hands-on System Design roadmap from networking and caching to consistent hashing, message queues, and multi-region resilience.',
  },
  {
    label: 'AI & ML Engineer',
    subject: 'Machine Learning & LLMs',
    goal: 'Applied AI Engineer',
    tech: 'Python, PyTorch, RAG, FastAPI',
    prompt:
      'Design a complete Applied AI & Machine Learning roadmap from Python foundations and neural networks to LLM evaluation and RAG pipelines.',
  },
  {
    label: 'DSA & Interviews',
    subject: 'Algorithms & Data Structures',
    goal: 'FAANG / Product Engineering',
    tech: 'C++ / Python, LeetCode',
    prompt:
      'Create a structured 60-day Data Structures and Algorithms roadmap covering arrays, trees, graphs, dynamic programming, and timed mock rounds.',
  },
];

const MENTOR_STARTERS = [
  'Explain the hardest concept in my active roadmap with a real-world analogy.',
  'Give me a 30-minute revision plan for today based on my current progress.',
  'Quiz me with 3 quick conceptual questions on my current topic.',
];

export function AiWorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const initialTab = (searchParams.get('tab') as AiTab) || 'generate';
  const [activeTab, setActiveTab] = useState<AiTab>(
    tabs.some((t) => t.id === initialTab) ? initialTab : 'generate',
  );

  useEffect(() => {
    const t = searchParams.get('tab') as AiTab | null;
    if (t && tabs.some((item) => item.id === t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  const selectTab = (tab: AiTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const statusQuery = useQuery({
    queryKey: ['ai', 'status'],
    queryFn: () =>
      apiRequest<{
        configured: boolean;
        model: string;
        availableModels: Array<{ id: string; label: string }>;
        dailyLimit: number | null;
        usedToday: number;
        remainingToday: number | null;
        unlimited?: boolean;
        windowMinutes?: number;
        tinyfish?: {
          configured: boolean;
          model: string;
          limit: number | null;
          used: number;
          remaining: number | null;
          unlimited?: boolean;
          windowMinutes?: number;
        };
      }>('/ai/status'),
  });

  const [selectedModel, setSelectedModel] = useState<string>('gemini-3.5-flash-lite');

  useEffect(() => {
    if (statusQuery.data?.model) {
      setSelectedModel((prev) =>
        statusQuery.data?.availableModels?.some((m) => m.id === prev)
          ? prev
          : statusQuery.data!.model,
      );
    }
  }, [statusQuery.data]);

  const roadmapsQuery = useQuery({
    queryKey: ['roadmaps', 'mine'],
    queryFn: () => apiRequest<{ items: RoadmapListItem[] }>('/roadmaps?scope=mine&limit=50'),
  });
  const roadmaps = roadmapsQuery.data?.items || [];

  // A. Generator State
  const [genPrompt, setGenPrompt] = useState('');
  const [genSubject, setGenSubject] = useState('');
  const [genLevel, setGenLevel] = useState<Difficulty>('BEGINNER');
  const [genGoal, setGenGoal] = useState('');
  const [genDailyMins, setGenDailyMins] = useState(90);
  const [genDurationDays, setGenDurationDays] = useState(60);
  const [genTech, setGenTech] = useState('');
  const [genPrefs, setGenPrefs] = useState('');
  const [generatedDraft, setGeneratedDraft] = useState<GeneratedRoadmap | null>(null);

  const generateMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ draft: GeneratedRoadmap }>('/ai/generate-roadmap', {
        method: 'POST',
        body: JSON.stringify({
          prompt: genPrompt,
          subject: genSubject || undefined,
          currentLevel: genLevel,
          learningGoal: genGoal || undefined,
          dailyStudyMinutes: genDailyMins,
          targetDurationDays: genDurationDays,
          preferredTechnologies: genTech || undefined,
          learningPreferences: genPrefs || undefined,
          model: selectedModel,
        }),
      }),
    onSuccess: (res) => {
      setGeneratedDraft(res.draft);
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] });
      toast({ variant: 'success', title: 'Roadmap draft generated! Review below.' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Roadmap generation failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const saveDraftMutation = useMutation({
    mutationFn: (draft: GeneratedRoadmap) =>
      apiRequest<{ id: string }>('/ai/save-roadmap', {
        method: 'POST',
        body: JSON.stringify(draft),
      }),
    onSuccess: (saved) => {
      toast({ variant: 'success', title: 'Roadmap saved to your workspace!' });
      setGeneratedDraft(null);
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      navigate(`/roadmaps/${saved.id}`);
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save roadmap',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  // B. Improver State
  const [improveRoadmapId, setImproveRoadmapId] = useState(
    searchParams.get('roadmapId') || '',
  );
  const [improvePreset, setImprovePreset] = useState('EXPAND');
  const [improveInstruction, setImproveInstruction] = useState(
    'Expand missing practical topics and strengthen the project milestones.',
  );
  const [improveProposal, setImproveProposal] = useState<{
    summary: string;
    rationale: string[];
    proposedRoadmap: GeneratedRoadmap;
  } | null>(null);

  const improveMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        proposal: {
          summary: string;
          rationale: string[];
          proposedRoadmap: GeneratedRoadmap;
        };
      }>('/ai/improve-roadmap', {
        method: 'POST',
        body: JSON.stringify({
          roadmapId: improveRoadmapId,
          preset: improvePreset,
          instruction: improveInstruction,
          model: selectedModel,
        }),
      }),
    onSuccess: (res) => {
      setImproveProposal(res.proposal);
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] });
      toast({ variant: 'success', title: 'Improvement proposal ready' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Improvement failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  // C. Progress Analyst State
  const [analystDays, setAnalystDays] = useState(30);
  const [analystRoadmapId, setAnalystRoadmapId] = useState('');
  const [analysisResult, setAnalysisResult] = useState<{
    analysis: {
      headline: string;
      consistencyScore: number;
      summary: string;
      strengths: string[];
      delayedOrWeakAreas: string[];
      inactiveRoadmaps: string[];
      recommendations: Array<{ title: string; action: string; priority: string }>;
      weeklySummary: string;
    };
    snapshot: {
      overview: Record<string, unknown>;
    };
  } | null>(null);

  const analyzeMutation = useMutation({
    mutationFn: () =>
      apiRequest<NonNullable<typeof analysisResult>>('/ai/analyze-progress', {
        method: 'POST',
        body: JSON.stringify({
          roadmapId: analystRoadmapId || undefined,
          days: analystDays,
          model: selectedModel,
        }),
      }),
    onSuccess: (res) => {
      setAnalysisResult(res);
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Analysis failed',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  // D. AI Study Planner State
  const [planRoadmapId, setPlanRoadmapId] = useState('');
  const [planDays, setPlanDays] = useState(7);
  const [planDailyMins, setPlanDailyMins] = useState(90);
  const [planFocusNotes, setPlanFocusNotes] = useState('');
  const [planDraft, setPlanDraft] = useState<{
    title: string;
    strategySummary: string;
    items: Array<{
      dayOffset: number;
      topicId?: string | null;
      topicTitle: string;
      plannedMinutes: number;
      focusNotes: string;
    }>;
  } | null>(null);

  const [planInputs, setPlanInputs] = useState<{ roadmapId: string; days: number; dailyStudyMinutes: number; focusNotes: string; model: string; startDate: string } | null>(null);
  const currentPlanInputs = { roadmapId: planRoadmapId, days: planDays, dailyStudyMinutes: planDailyMins, focusNotes: planFocusNotes, model: selectedModel };
  const draftChanged = !!planInputs && JSON.stringify(currentPlanInputs) !== JSON.stringify({ roadmapId: planInputs.roadmapId, days: planInputs.days, dailyStudyMinutes: planInputs.dailyStudyMinutes, focusNotes: planInputs.focusNotes, model: planInputs.model });

  const aiPlanMutation = useMutation({
    mutationFn: (inputs: typeof currentPlanInputs) =>
      apiRequest<{ draft: NonNullable<typeof planDraft>; startDate: string }>(
        '/ai/create-study-plan',
        {
          method: 'POST',
          body: JSON.stringify({
            roadmapId: inputs.roadmapId || undefined,
            days: inputs.days,
            dailyStudyMinutes: inputs.dailyStudyMinutes,
            focusNotes: inputs.focusNotes || undefined,
            model: inputs.model,
          }),
        },
      ),
    onSuccess: (res, inputs) => {
      setPlanInputs({ ...inputs, startDate: res.startDate });
      setPlanDraft(res.draft);
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] });
      toast({ variant: 'success', title: 'Study schedule drafted!' });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not generate study plan',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const savePlanMutation = useMutation({
    mutationFn: () => {
      if (!planDraft || !planInputs || draftChanged) throw new Error('Regenerate the schedule after changing its inputs');
      const start = new Date(planInputs.startDate);
      const end = new Date(start.getTime() + (planInputs.days - 1) * 86400000);

      return apiRequest('/study-plans', {
        method: 'POST',
        body: JSON.stringify({
          title: planDraft.title,
          roadmapId: planInputs.roadmapId || null,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          notes: planDraft.strategySummary,
          items: planDraft.items.map((item) => {
            const d = new Date(start.getTime() + item.dayOffset * 86400000);
            return {
              topicId: item.topicId || null,
              title: item.topicTitle,
              scheduledDate: d.toISOString(),
              plannedMinutes: item.plannedMinutes,
              notes: item.focusNotes,
            };
          }),
        }),
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Study plan saved to Study Planner!' });
      setPlanDraft(null);
      queryClient.invalidateQueries({ queryKey: ['study-plans'] });
      navigate('/planner');
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save study plan',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  // E. Quiz Tester State
  const [quizTopicTitle, setQuizTopicTitle] = useState('');
  const [quizTopicId, setQuizTopicId] = useState(searchParams.get('topicId') || '');
  const [quizRoadmapId, setQuizRoadmapId] = useState('');

  useEffect(() => {
    const urlTopicId = searchParams.get('topicId');
    if (urlTopicId) {
      setQuizTopicId(urlTopicId);
    }
  }, [searchParams]);
  const [quizDifficulty, setQuizDifficulty] = useState<Difficulty>('INTERMEDIATE');
  const [quizCount, setQuizCount] = useState(5);
  const [activeQuiz, setActiveQuiz] = useState<{
    id: string;
    title: string;
    questions: Array<{
      id: string;
      questionType: string;
      prompt: string;
      options: string[];
    }>;
  } | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizResult, setQuizResult] = useState<{
    attempt: { score: number; totalQuestions: number; percentage: number };
    evaluated: Array<{
      questionId: string;
      prompt: string;
      userAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      explanation: string;
      conceptTag: string;
    }>;
    weakAreas: string[];
  } | null>(null);

  const quizzesQuery = useQuery({
    queryKey: ['ai', 'quizzes'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          title: string;
          difficulty: string;
          questions: Array<{
            id: string;
            questionType: string;
            prompt: string;
            options: string[];
          }>;
          attempts: Array<{ percentage: number; score: number; totalQuestions: number }>;
        }>
      >('/ai/quizzes'),
    enabled: activeTab === 'quiz',
  });

  const generateQuizMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ quiz: NonNullable<typeof activeQuiz> }>('/ai/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          roadmapId: quizRoadmapId || undefined,
          topicId: quizTopicId || undefined,
          topicTitle: quizTopicTitle || undefined,
          difficulty: quizDifficulty,
          questionCount: quizCount,
          model: selectedModel,
        }),
      }),
    onSuccess: (res) => {
      setActiveQuiz(res.quiz);
      setQuizAnswers({});
      setQuizResult(null);
      queryClient.invalidateQueries({ queryKey: ['ai', 'quizzes'] });
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Quiz generation failed',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const submitQuizMutation = useMutation({
    mutationFn: () => {
      if (!activeQuiz) throw new Error('No active quiz');
      return apiRequest<NonNullable<typeof quizResult>>(
        `/ai/quizzes/${activeQuiz.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            answers: activeQuiz.questions.map((q) => ({
              questionId: q.id,
              answer: quizAnswers[q.id] || '',
            })),
          }),
        },
      );
    },
    onSuccess: (res) => {
      setQuizResult(res);
      queryClient.invalidateQueries({ queryKey: ['ai', 'quizzes'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not submit quiz',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  // F. Mentor Chat State
  const [selectedConvId, setSelectedConvId] = useState<string | undefined>(undefined);
  const [chatRoadmapId, setChatRoadmapId] = useState<string>('');
  const [chatInput, setChatInput] = useState(searchParams.get('prompt') || '');

  const conversationsQuery = useQuery({
    queryKey: ['ai', 'conversations'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          title: string;
          updatedAt: string;
          roadmap?: { id: string; title: string } | null;
        }>
      >('/ai/conversations'),
    enabled: activeTab === 'mentor',
  });

  const activeConvQuery = useQuery({
    queryKey: ['ai', 'conversation', selectedConvId],
    queryFn: () =>
      apiRequest<{
        id: string;
        title: string;
        messages: Array<{ id: string; role: 'USER' | 'ASSISTANT'; content: string }>;
      }>(`/ai/conversations/${selectedConvId}`),
    enabled: activeTab === 'mentor' && Boolean(selectedConvId),
  });

  const chatMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        conversationId: string;
        userMessage: { id: string; role: 'USER'; content: string };
        assistantMessage: { id: string; role: 'ASSISTANT'; content: string };
      }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: selectedConvId,
          roadmapId: chatRoadmapId || null,
          message: chatInput,
          model: selectedModel,
        }),
      }),
    onSuccess: (res) => {
      setChatInput('');
      setSelectedConvId(res.conversationId);
      queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] });
      queryClient.invalidateQueries({ queryKey: ['ai', 'conversation', res.conversationId] });
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Chat failed',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const deleteConvMutation = useMutation({
    mutationFn: (convId: string) =>
      apiRequest(`/ai/conversations/${convId}`, { method: 'DELETE' }),
    onSuccess: (_d, convId) => {
      if (selectedConvId === convId) setSelectedConvId(undefined);
      queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not delete conversation',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  // G. Resource Finder State
  const [resQuery, setResQuery] = useState('');
  const [foundResources, setFoundResources] = useState<{
    topic: string;
    verificationNotice: string;
    provider?: 'tinyfish' | 'gemini';
    resources: Array<{
      title: string;
      type: ResourceType;
      url?: string | null;
      searchHint: string;
      description: string;
      whyUseful: string;
      verified: boolean;
      provider?: 'tinyfish' | 'gemini';
      verificationStatus?: 'VERIFIED' | 'SEARCH_RETRIEVED' | 'UNVERIFIED';
    }>;
  } | null>(null);

  const findResourcesMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ result: NonNullable<typeof foundResources> }>('/ai/find-resources', {
        method: 'POST',
        body: JSON.stringify({ query: resQuery, model: selectedModel }),
      }),
    onSuccess: (res) => {
      setFoundResources(res.result);
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Resource search failed',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const saveFoundResourceMutation = useMutation({
    mutationFn: (r: NonNullable<typeof foundResources>['resources'][number]) => {
      const trimmedTitle = r.title.trim();
      const safeTitle =
        trimmedTitle.length > 200
          ? `${trimmedTitle.slice(0, 197).trimEnd()}...`
          : trimmedTitle;
      const safeDescription = `${r.description}\nSearch hint: ${r.searchHint}`.slice(0, 10000);
      return apiRequest('/resources', {
        method: 'POST',
        body: JSON.stringify({
          title: safeTitle,
          url: r.url ? r.url.slice(0, 1000) : null,
          description: safeDescription,
          type: r.type,
          notes: (r.whyUseful || '').slice(0, 5000),
          verified: false,
        }),
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Saved to Resource Library' });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save resource',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const formatQuotaWindow = (minutes: number) => {
    if (minutes === 60) {
      return {
        unit: 'hour',
        perLabel: 'per hour',
        shortPer: '/ hr',
        adjective: 'hourly',
        resetLabel: '1 hour',
      };
    }
    return {
      unit: `${minutes}-minute window`,
      perLabel: `per ${minutes} minutes`,
      shortPer: `/ ${minutes}m`,
      adjective: `${minutes}-minute`,
      resetLabel: `${minutes} minutes`,
    };
  };

  const aiConfigured = statusQuery.data?.configured ?? true;
  const aiUnlimited = Boolean(statusQuery.data?.unlimited);
  const aiWindow = formatQuotaWindow(statusQuery.data?.windowMinutes ?? 60);
  const usedToday = statusQuery.data?.usedToday ?? 0;
  const dailyLimit = statusQuery.data?.dailyLimit ?? null;
  const remainingToday = statusQuery.data?.remainingToday ?? null;
  const quotaPct =
    aiUnlimited || dailyLimit === null
      ? 0
      : Math.min(100, Math.round((usedToday / Math.max(1, dailyLimit)) * 100));

  const isResourceTab = activeTab === 'resources';
  const tfStatus = statusQuery.data?.tinyfish;
  const tfConfigured = tfStatus?.configured ?? false;
  const tfUnlimited = Boolean(tfStatus?.unlimited ?? aiUnlimited);
  const tfWindow = formatQuotaWindow(tfStatus?.windowMinutes ?? 60);
  const tfLimit = tfStatus?.limit ?? null;
  const tfUsed = tfStatus?.used ?? 0;
  const tfRemaining = tfStatus?.remaining ?? null;
  const tfPct =
    tfUnlimited || tfLimit === null
      ? 0
      : Math.min(100, Math.round((tfUsed / Math.max(1, tfLimit)) * 100));

  const aiQuotaCopy = aiUnlimited
    ? 'your unlimited Zuno AI quota'
    : dailyLimit !== null
      ? `your ${aiWindow.adjective} Zuno AI quota of ${dailyLimit} requests ${aiWindow.perLabel}`
      : `your ${aiWindow.adjective} Zuno AI quota`;
  const tinyfishQuotaSummary =
    tfUnlimited
      ? `unlimited searches for admin accounts, separate from ${aiQuotaCopy}`
      : tfLimit !== null
        ? `up to ${tfLimit} searches ${tfWindow.perLabel}, separate from ${aiQuotaCopy}`
        : `separate from ${aiQuotaCopy}`;

  return (
    <div className="space-y-6">
      {/* Dark Forest Studio Command Header */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-5 text-[#fffdf8] shadow-[var(--rc-shadow)] sm:p-6">
        <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rc-mint)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--rc-forest-deep)]">
                <Sparkles className="h-3 w-3" />
                Zuno AI Studio
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rc-mint)]">
                <ShieldCheck className="h-3 w-3" />
                Automatic identifier masking
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#fffdf8] sm:text-3xl">
              Zuno AI Workspace
            </h2>
            <p className="max-w-2xl text-sm text-[var(--rc-forest-muted)]">
              Generate structured roadmaps, analyze real progress, plan study weeks, and
              test your mastery. Leave personal or confidential information out of prompts.
            </p>
          </div>

          {statusQuery.isLoading ? (
            <div className="h-24 w-full animate-pulse rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] sm:min-w-[290px] sm:max-w-[300px]" />
          ) : statusQuery.isError ? (
            <div className="flex flex-col gap-2 rounded-xl border border-[#5e4b2a] bg-[#2d2415] p-3.5 text-xs text-[#efd092] sm:min-w-[290px]">
              <span className="font-semibold">Unable to load AI &amp; TinyFish usage</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => statusQuery.refetch()}
                className="border-[var(--rc-forest-line)] bg-[var(--rc-forest)] text-[#fffdf8] hover:bg-[var(--rc-forest-deep)]"
              >
                Retry
              </Button>
            </div>
          ) : statusQuery.data ? (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] p-3.5 sm:min-w-[290px]">
              {isResourceTab ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rc-forest-muted)]">
                      Active Model
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                        !tfConfigured
                          ? 'bg-[#2d2415] text-[#efd092]'
                          : !tfUnlimited && tfRemaining === 0
                            ? 'bg-[#4f2222] text-[#f4b4b4]'
                            : 'bg-[#263d2f] text-[var(--rc-mint)]',
                      )}
                    >
                      {tfUnlimited
                        ? 'Unlimited'
                        : tfLimit !== null && tfRemaining !== null
                          ? `${tfRemaining} / ${tfLimit} left ${tfWindow.shortPer}`
                          : 'Unavailable'}
                    </span>
                  </div>

                  <div className="flex h-9 w-full items-center justify-between rounded-lg border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] px-3 text-xs font-semibold text-[#fffdf8]">
                    <span className="flex items-center gap-2">
                      <Search className="h-3.5 w-3.5 text-[var(--rc-mint)]" />
                      {tfStatus?.model || 'TinyFish Web Search'}
                    </span>
                    <span className="text-[10px] font-medium text-[var(--rc-forest-muted)]">
                      {tfConfigured ? 'Live' : 'Fallback'}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rc-forest)]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          !tfUnlimited && tfRemaining === 0
                            ? 'bg-[var(--rc-danger-button)]'
                            : 'bg-[var(--rc-mint)]',
                        )}
                        style={{ width: `${100 - tfPct}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-[var(--rc-forest-muted)]">
                      {tfUnlimited
                        ? 'Unlimited searches • Admin account'
                        : tfLimit !== null
                          ? `${tfUsed} of ${tfLimit} used this ${tfWindow.unit} • Resets every ${tfWindow.resetLabel}`
                          : 'Usage limit unavailable'}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rc-forest-muted)]">
                      Active Model
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                        !aiConfigured
                          ? 'bg-[#2d2415] text-[#efd092]'
                          : !aiUnlimited && remainingToday === 0
                            ? 'bg-[#4f2222] text-[#f4b4b4]'
                            : 'bg-[#263d2f] text-[var(--rc-mint)]',
                      )}
                    >
                      {aiUnlimited
                        ? 'Unlimited'
                        : dailyLimit !== null && remainingToday !== null
                          ? `${remainingToday} / ${dailyLimit} left ${aiWindow.shortPer}`
                          : 'Unavailable'}
                    </span>
                  </div>

                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    aria-label="Select Gemini AI model"
                    className="h-9 w-full rounded-lg border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] px-3 text-xs font-semibold text-[#fffdf8] outline-none transition focus:border-[var(--rc-mint)] focus:ring-1 focus:ring-[var(--rc-mint)]"
                  >
                    {(statusQuery.data.availableModels || []).map((m) => (
                      <option key={m.id} value={m.id} className="bg-[var(--rc-forest)] text-[#fffdf8]">
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rc-forest)]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          !aiUnlimited && remainingToday === 0
                            ? 'bg-[var(--rc-danger-button)]'
                            : 'bg-[var(--rc-mint)]',
                        )}
                        style={{ width: `${100 - quotaPct}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-[var(--rc-forest-muted)]">
                      {aiUnlimited
                        ? 'Unlimited requests • Admin account'
                        : dailyLimit !== null
                          ? `${usedToday} of ${dailyLimit} used this ${aiWindow.unit} • Resets every ${aiWindow.resetLabel}`
                          : 'Usage limit unavailable'}
                    </p>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {!aiConfigured && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] p-4 text-sm text-[var(--rc-warning-text)]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--rc-warning)]" />
          <div>
            <p className="font-semibold">GEMINI_API_KEY is not configured</p>
            <p className="mt-0.5 text-xs text-[var(--rc-warning-text)]">
              Zuno AI makes server-side Gemini requests and never fabricates AI responses.
              Add a valid <code>GEMINI_API_KEY</code> to your <code>.env</code> file and
              restart the backend server to enable live AI generation.
            </p>
          </div>
        </div>
      )}

      {/* Studio Tool Switcher (Horizontal Pill Bar) */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-1.5 shadow-[var(--rc-shadow)]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              title={tab.shortDesc}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
                active
                  ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                  : 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4',
                  active ? 'text-[var(--rc-button-text)]' : 'text-[var(--rc-text-secondary)]',
                )}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB A: AI Roadmap Generator (2-Column Studio Layout) */}
      {activeTab === 'generate' && (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Left Column: 1. Define & Parameters */}
          <Card className="xl:col-span-5 border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">1. Define &amp; Parameters</CardTitle>
              <CardDescription>
                Pick a template or describe your goal in natural language.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  generateMutation.mutate();
                }}
                className="space-y-4"
              >
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--rc-text-secondary)]">
                    <Zap className="h-3.5 w-3.5 text-[var(--rc-warning)]" />
                    Quick Templates
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {GENERATOR_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setGenPrompt(preset.prompt);
                          setGenSubject(preset.subject);
                          setGenGoal(preset.goal);
                          setGenTech(preset.tech);
                        }}
                        className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rc-text)] transition hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label htmlFor="ai-prompt">Prompt</Label>
                  <Textarea
                    id="ai-prompt"
                    required
                    rows={4}
                    value={genPrompt}
                    onChange={(e) => setGenPrompt(e.target.value)}
                    placeholder="e.g. Create a complete Machine Learning roadmap from beginner to advanced level. My goal is to become an ML Engineer. I can study 2 hours every day."
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="ai-mins">Study Pace (mins/day)</Label>
                    <Input
                      id="ai-mins"
                      type="number"
                      min={15}
                      value={genDailyMins}
                      onChange={(e) => setGenDailyMins(Number(e.target.value) || 60)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="ai-days">Duration (days)</Label>
                    <Input
                      id="ai-days"
                      type="number"
                      min={7}
                      value={genDurationDays}
                      onChange={(e) => setGenDurationDays(Number(e.target.value) || 60)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="ai-lvl">Skill Level</Label>
                    <Select
                      id="ai-lvl"
                      value={genLevel}
                      onChange={(e) => setGenLevel(e.target.value as Difficulty)}
                    >
                      <option value="BEGINNER">Beginner</option>
                      <option value="INTERMEDIATE">Intermediate</option>
                      <option value="ADVANCED">Advanced</option>
                      <option value="EXPERT">Expert</option>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="ai-goal">Target Goal</Label>
                    <Input
                      id="ai-goal"
                      value={genGoal}
                      onChange={(e) => setGenGoal(e.target.value)}
                      placeholder="e.g. ML Engineer"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ai-sub">Subject (optional)</Label>
                    <Input
                      id="ai-sub"
                      value={genSubject}
                      onChange={(e) => setGenSubject(e.target.value)}
                      placeholder="e.g. Machine Learning"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ai-tech">Technologies</Label>
                    <Input
                      id="ai-tech"
                      value={genTech}
                      onChange={(e) => setGenTech(e.target.value)}
                      placeholder="Python, PyTorch, SQL"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="ai-pref">Learning Focus / Style</Label>
                  <Input
                    id="ai-pref"
                    value={genPrefs}
                    onChange={(e) => setGenPrefs(e.target.value)}
                    placeholder="Practical Projects + Math"
                  />
                </div>

                <Button
                  type="submit"
                  variant="gradient"
                  loading={generateMutation.isPending}
                  disabled={genPrompt.trim().length < 8}
                  className="w-full rounded-lg"
                >
                  <Sparkles className="h-4 w-4" />
                  Generate Roadmap
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Right Column: 2. Live Preview & Interactive Roadmap */}
          <div className="xl:col-span-7">
            {generatedDraft ? (
              <RoadmapPreviewEditor
                draft={generatedDraft}
                onChange={setGeneratedDraft}
                onSave={() => saveDraftMutation.mutate(generatedDraft)}
                onRegenerate={() => generateMutation.mutate()}
                onCancel={() => setGeneratedDraft(null)}
                saving={saveDraftMutation.isPending}
                regenerating={generateMutation.isPending}
              />
            ) : (
              <Card className="flex h-full min-h-[460px] flex-col justify-between border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
                <CardHeader className="border-b border-[var(--rc-border)] pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[var(--rc-primary)]" />
                      <CardTitle className="text-base">
                        2. Live Preview &amp; Interactive Roadmap
                      </CardTitle>
                    </div>
                    <Badge variant="slate">Awaiting prompt</Badge>
                  </div>
                  <CardDescription>
                    Your generated curriculum, modules, estimated hours, and resources will appear
                    here for review before saving.
                  </CardDescription>
                </CardHeader>
                <CardContent className="roadcode-dot-canvas flex flex-1 flex-col items-center justify-center rounded-b-xl p-8 text-center">
                  <div className="flex w-full max-w-md flex-col items-center">
                    {[
                      { phase: 'Phase 1', label: 'Foundations & Core Mental Models' },
                      { phase: 'Phase 2', label: 'Hands-on Skills & Projects' },
                      { phase: 'Phase 3', label: 'Capstone & Interview Readiness' },
                    ].map((node, idx) => (
                      <div key={node.phase} className="flex w-full flex-col items-center">
                        <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--rc-border)] bg-[var(--rc-surface)] px-4 py-3.5 text-left shadow-sm">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--rc-primary)]">
                              {node.phase}
                            </p>
                            <p className="truncate text-sm font-semibold text-[var(--rc-text)]">
                              {node.label}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                            <span className="h-2 w-8 rounded-full bg-[var(--rc-wash)]" />
                            <span className="h-2 w-5 rounded-full bg-[var(--rc-bg-secondary)]" />
                          </div>
                        </div>
                        {idx < 2 && (
                          <div
                            aria-hidden="true"
                            className="h-5 w-px border-l-2 border-dashed border-[var(--rc-border)]"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                  <p className="mt-6 max-w-md text-xs text-[var(--rc-text-secondary)]">
                    Pick a quick template or describe your goal on the left, then click{' '}
                    <strong className="text-[var(--rc-text)]">Generate Roadmap</strong>{' '}
                    to preview and edit before saving.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB B: AI Roadmap Improver */}
      {activeTab === 'improve' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI Roadmap Improver</CardTitle>
              <CardDescription>
                Propose structural upgrades to an existing roadmap. Your original roadmap
                will never be overwritten automatically.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="imp-rm">Select Roadmap</Label>
                  <Select
                    id="imp-rm"
                    value={improveRoadmapId}
                    onChange={(e) => setImproveRoadmapId(e.target.value)}
                  >
                    <option value="">Choose a roadmap...</option>
                    {roadmaps.map((rm) => (
                      <option key={rm.id} value={rm.id}>
                        {rm.title} ({rm.progress.percentage}%)
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="imp-preset">Optimization Goal</Label>
                  <Select
                    id="imp-preset"
                    value={improvePreset}
                    onChange={(e) => setImprovePreset(e.target.value)}
                  >
                    <option value="EXPAND">Expand this roadmap</option>
                    <option value="ADD_MISSING_TOPICS">Add missing topics</option>
                    <option value="REORGANIZE_PHASES">Reorganize learning phases</option>
                    <option value="BEGINNER_FRIENDLY">Make it beginner-friendly</option>
                    <option value="INDUSTRY_ORIENTED">Make it industry-oriented</option>
                    <option value="ADVANCED_CONCEPTS">Add advanced concepts</option>
                    <option value="REDUCE_DURATION">Reduce learning duration</option>
                    <option value="CUSTOM">Custom instruction</option>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="imp-inst">Specific Instructions</Label>
                <Textarea
                  id="imp-inst"
                  value={improveInstruction}
                  onChange={(e) => setImproveInstruction(e.target.value)}
                />
              </div>

              <div className="flex justify-end">
                <Button
                  variant="gradient"
                  disabled={!improveRoadmapId}
                  loading={improveMutation.isPending}
                  onClick={() => improveMutation.mutate()}
                >
                  <Wand2 className="h-4 w-4" />
                  Analyze &amp; Propose Improvements
                </Button>
              </div>
            </CardContent>
          </Card>

          {improveProposal && (
            <div className="space-y-4">
              <Card className="border-[var(--rc-border)] bg-[var(--rc-wash)]">
                <CardContent className="p-5">
                  <p className="text-sm font-bold text-[var(--rc-text)]">
                    AI Improvement Summary
                  </p>
                  <p className="mt-1 text-sm text-[var(--rc-text-secondary)]">{improveProposal.summary}</p>
                  {improveProposal.rationale.length > 0 && (
                    <ul className="mt-3 list-disc pl-5 text-xs text-[var(--rc-text-secondary)] space-y-1">
                      {improveProposal.rationale.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <RoadmapPreviewEditor
                draft={improveProposal.proposedRoadmap}
                onChange={(next) =>
                  setImproveProposal({ ...improveProposal, proposedRoadmap: next })
                }
                onSave={() => saveDraftMutation.mutate(improveProposal.proposedRoadmap)}
                onCancel={() => setImproveProposal(null)}
                saving={saveDraftMutation.isPending}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB C: AI Progress Analyst */}
      {activeTab === 'analyst' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI Progress Analyst</CardTitle>
              <CardDescription>
                Evaluates your real database records—completed topics, study sessions,
                streaks, and inactive roadmaps—without fabricating metrics.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-4">
              <div className="w-full sm:w-64">
                <Label htmlFor="an-rm">Scope</Label>
                <Select
                  id="an-rm"
                  value={analystRoadmapId}
                  onChange={(e) => setAnalystRoadmapId(e.target.value)}
                >
                  <option value="">All My Roadmaps</option>
                  {roadmaps.map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      {rm.title}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-full sm:w-44">
                <Label htmlFor="an-days">Window</Label>
                <Select
                  id="an-days"
                  value={analystDays}
                  onChange={(e) => setAnalystDays(Number(e.target.value))}
                >
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={90}>Last 90 days</option>
                </Select>
              </div>
              <Button
                variant="gradient"
                loading={analyzeMutation.isPending}
                onClick={() => analyzeMutation.mutate()}
              >
                <BarChart2 className="h-4 w-4" />
                Run Progress Analysis
              </Button>
            </CardContent>
          </Card>

          {analysisResult && (
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>{analysisResult.analysis.headline}</CardTitle>
                    <Badge variant="blue">
                      Consistency: {analysisResult.analysis.consistencyScore}/100
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5 text-sm">
                  <p className="text-[var(--rc-text-secondary)] leading-relaxed">
                    {analysisResult.analysis.summary}
                  </p>
                  <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4">
                    <p className="font-semibold text-[var(--rc-text)]">Weekly Summary</p>
                    <p className="mt-1 text-[var(--rc-text-secondary)]">
                      {analysisResult.analysis.weeklySummary}
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="font-semibold text-[var(--rc-success-text)]">Strengths</p>
                      <ul className="mt-2 list-disc pl-4 space-y-1 text-[var(--rc-text-secondary)]">
                        {analysisResult.analysis.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-[var(--rc-warning-text)]">
                        Delayed / Weak Areas
                      </p>
                      <ul className="mt-2 list-disc pl-4 space-y-1 text-[var(--rc-text-secondary)]">
                        {analysisResult.analysis.delayedOrWeakAreas.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Recommended Next Actions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {analysisResult.analysis.recommendations.map((rec, i) => (
                    <div key={i} className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--rc-text)]">{rec.title}</p>
                        <Badge variant="violet">{rec.priority}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">{rec.action}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* TAB D: AI Study Planner */}
      {activeTab === 'planner' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI Study Planner</CardTitle>
              <CardDescription>
                Generate a daily schedule from your pending roadmap topics and save it
                directly into your Study Planner.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Link to="/planner" className="inline-block text-sm font-medium text-[var(--rc-primary)] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]">View saved study plans</Link>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="pl-rm">Roadmap (optional)</Label>
                  <Select
                    id="pl-rm"
                    value={planRoadmapId}
                    onChange={(e) => setPlanRoadmapId(e.target.value)}
                  >
                    <option value="">All active roadmaps</option>
                    {roadmaps.map((rm) => (
                      <option key={rm.id} value={rm.id}>
                        {rm.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="pl-days">Schedule Days</Label>
                  <Input
                    id="pl-days"
                    type="number"
                    min={1}
                    max={14}
                    value={planDays}
                    onChange={(e) => setPlanDays(Number(e.target.value) || 7)}
                  />
                </div>
                <div>
                  <Label htmlFor="pl-mins">Daily Study Minutes</Label>
                  <Input
                    id="pl-mins"
                    type="number"
                    min={15}
                    max={720}
                    value={planDailyMins}
                    onChange={(e) => setPlanDailyMins(Number(e.target.value) || 90)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="pl-notes">Focus Preferences</Label>
                <Input
                  id="pl-notes"
                  value={planFocusNotes}
                  onChange={(e) => setPlanFocusNotes(e.target.value)}
                  placeholder="e.g. Prioritize hands-on coding exercises on weekends"
                />
              </div>
              <div className="flex justify-end">
                <Button
                  variant="gradient"
                  loading={aiPlanMutation.isPending}
                  onClick={() => aiPlanMutation.mutate(currentPlanInputs)}
                >
                  <CalendarClock className="h-4 w-4" />
                  Generate Study Schedule
                </Button>
              </div>
            </CardContent>
          </Card>

          {planDraft && (
            <Card className="border-[var(--rc-primary)]">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>{planDraft.title}</CardTitle>
                    <CardDescription>{planDraft.strategySummary}</CardDescription>
                  </div>
                  <Button
                    variant="gradient"
                    loading={savePlanMutation.isPending}
                    disabled={draftChanged}
                    onClick={() => savePlanMutation.mutate()}
                  >
                    Save to Study Planner
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {draftChanged && <p className="text-sm text-[var(--rc-text-secondary)]">Inputs changed. Regenerate the schedule before saving.</p>}
                {planDraft.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5"
                  >
                    <div>
                      <span className="text-xs font-bold text-[var(--rc-primary)]">
                        Day {item.dayOffset + 1}
                      </span>
                      <p className="text-sm font-semibold text-[var(--rc-text)]">
                        {item.topicTitle}
                      </p>
                      {item.focusNotes && (
                        <p className="text-xs text-[var(--rc-text-secondary)]">{item.focusNotes}</p>
                      )}
                    </div>
                    <Badge variant="slate">{item.plannedMinutes} mins</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB E: AI Knowledge Tester */}
      {activeTab === 'quiz' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI Knowledge Tester</CardTitle>
              <CardDescription>
                Generate custom quizzes with multiple-choice, true/false, and short-answer
                questions. Attempts and weak areas are saved automatically.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <Label htmlFor="qz-title">Topic or Concept</Label>
                  <Input
                    id="qz-title"
                    value={quizTopicTitle}
                    onChange={(e) => {
                      setQuizTopicTitle(e.target.value);
                      if (quizTopicId) setQuizTopicId('');
                    }}
                    placeholder="e.g. React Hooks & Reconciliation, SQL Indexes"
                  />
                  {quizTopicId && (
                    <div className="mt-1.5 flex items-center gap-2 text-xs text-[var(--rc-primary)]">
                      <span>Using selected roadmap topic</span>
                      <button
                        type="button"
                        onClick={() => setQuizTopicId('')}
                        className="underline hover:text-[var(--rc-primary-hover)]"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <Label htmlFor="qz-rm">Or Roadmap Context</Label>
                  <Select
                    id="qz-rm"
                    value={quizRoadmapId}
                    onChange={(e) => {
                      setQuizRoadmapId(e.target.value);
                      if (quizTopicId) setQuizTopicId('');
                    }}
                  >
                    <option value="">None</option>
                    {roadmaps.map((rm) => (
                      <option key={rm.id} value={rm.id}>
                        {rm.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="qz-diff">Difficulty</Label>
                  <Select
                    id="qz-diff"
                    value={quizDifficulty}
                    onChange={(e) => setQuizDifficulty(e.target.value as Difficulty)}
                  >
                    <option value="BEGINNER">Beginner</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="ADVANCED">Advanced</option>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Label htmlFor="qz-count" className="mb-0">
                    Questions:
                  </Label>
                  <Input
                    id="qz-count"
                    type="number"
                    min={3}
                    max={15}
                    value={quizCount}
                    onChange={(e) => setQuizCount(Number(e.target.value) || 5)}
                    className="w-20"
                  />
                </div>
                <Button
                  variant="gradient"
                  loading={generateQuizMutation.isPending}
                  onClick={() => generateQuizMutation.mutate()}
                  disabled={!quizTopicTitle.trim() && !quizTopicId && !quizRoadmapId}
                >
                  <BookOpen className="h-4 w-4" />
                  Generate Quiz
                </Button>
              </div>
            </CardContent>
          </Card>

          {activeQuiz && (
            <Card className="border-[var(--rc-primary)]">
              <CardHeader>
                <CardTitle>{activeQuiz.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {activeQuiz.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--rc-primary)]">
                        Question {idx + 1} · {q.questionType.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--rc-text)]">{q.prompt}</p>

                    {q.options && q.options.length > 0 ? (
                      <div className="space-y-2">
                        {q.options.map((opt) => (
                          <label
                            key={opt}
                            className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3.5 py-2.5 text-sm text-[var(--rc-text)] hover:border-[var(--rc-primary)]"
                          >
                            <input
                              type="radio"
                              name={q.id}
                              value={opt}
                              checked={quizAnswers[q.id] === opt}
                              className="accent-[var(--rc-primary)]"
                              onChange={(e) =>
                                setQuizAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: e.target.value,
                                }))
                              }
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <Input
                        value={quizAnswers[q.id] || ''}
                        onChange={(e) =>
                          setQuizAnswers((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder="Type your concise answer..."
                      />
                    )}
                  </div>
                ))}

                <div className="flex justify-end">
                  <Button
                    variant="gradient"
                    loading={submitQuizMutation.isPending}
                    onClick={() => submitQuizMutation.mutate()}
                  >
                    Submit &amp; Grade Quiz
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {quizResult && (
            <Card className="border-[var(--rc-success-border)]">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>
                    Score: {quizResult.attempt.score} /{' '}
                    {quizResult.attempt.totalQuestions} ({quizResult.attempt.percentage}
                    %)
                  </CardTitle>
                  {quizResult.weakAreas.length > 0 && (
                    <Badge variant="amber">
                      Review: {quizResult.weakAreas.join(', ')}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {quizResult.evaluated.map((ev) => (
                  <div
                    key={ev.questionId}
                    className={cn(
                      'rounded-lg border p-4 text-sm',
                      ev.isCorrect
                        ? 'border-[var(--rc-success-border)] bg-[var(--rc-success-bg)]'
                        : 'border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)]',
                    )}
                  >
                    <div className="flex items-center gap-2 font-semibold text-[var(--rc-text)]">
                      {ev.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 text-[var(--rc-success)]" />
                      ) : (
                        <XCircle className="h-4 w-4 text-[var(--rc-error)]" />
                      )}
                      <span>{ev.prompt}</span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
                      Your answer: <strong>{ev.userAnswer || '(blank)'}</strong> ·
                      Expected: <strong>{ev.correctAnswer}</strong>
                    </p>
                    <p className="mt-1.5 text-xs text-[var(--rc-text)]">{ev.explanation}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {quizzesQuery.data && quizzesQuery.data.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Previous Quizzes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {quizzesQuery.data.map((qz) => (
                  <div
                    key={qz.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[var(--rc-text)]">{qz.title}</p>
                      <p className="text-xs text-[var(--rc-text-secondary)]">
                        {qz.questions.length} questions ·{' '}
                        {qz.attempts[0]
                          ? `Last score: ${qz.attempts[0].percentage}%`
                          : 'Not attempted yet'}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setActiveQuiz(qz);
                        setQuizResult(null);
                        setQuizAnswers({});
                      }}
                    >
                      Retake
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB F: AI Learning Mentor */}
      {activeTab === 'mentor' && (
        <div className="grid gap-6 lg:grid-cols-4">
          <Card className="lg:col-span-1">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Conversations</CardTitle>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedConvId(undefined)}
                >
                  New
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {(conversationsQuery.data || []).length === 0 ? (
                <p className="text-xs text-[var(--rc-text-secondary)]">No saved conversations yet.</p>
              ) : (
                conversationsQuery.data?.map((conv) => (
                  <div
                    key={conv.id}
                    className={cn(
                      'flex items-center justify-between rounded-lg border px-3 py-2 text-xs transition',
                      selectedConvId === conv.id
                        ? 'border-[var(--rc-primary)] bg-[var(--rc-wash)] text-[var(--rc-primary)]'
                        : 'border-[var(--rc-border)] text-[var(--rc-text)] hover:bg-[var(--rc-bg-secondary)]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedConvId(conv.id)}
                      className="flex-1 truncate text-left font-medium"
                    >
                      {conv.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteConvMutation.mutate(conv.id)}
                      aria-label="Delete conversation"
                      className="ml-2 text-[var(--rc-placeholder)] hover:text-[var(--rc-error)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="flex flex-col lg:col-span-3 min-h-[520px]">
            <CardHeader className="border-b border-[var(--rc-border)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Zuno AI Learning Mentor</CardTitle>
                  <CardDescription>
                    Ask for explanations, examples, debugging help, or study guidance.
                  </CardDescription>
                </div>
                <Select
                  value={chatRoadmapId}
                  onChange={(e) => setChatRoadmapId(e.target.value)}
                  className="w-60 text-xs"
                  aria-label="Roadmap context"
                >
                  <option value="">General Learning Context</option>
                  {roadmaps.map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      Context: {rm.title}
                    </option>
                  ))}
                </Select>
              </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between p-5">
              <div className="flex-1 space-y-4 overflow-y-auto max-h-[400px] pr-1">
                {!activeConvQuery.data?.messages?.length ? (
                  <div className="flex flex-col items-center justify-center space-y-4 py-10 text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--rc-wash)] text-[var(--rc-primary)]">
                      <MessageSquare className="h-5 w-5" />
                    </div>
                    <p className="max-w-md text-sm text-[var(--rc-text-secondary)]">
                      Start a conversation below—Zuno AI uses your selected roadmap context
                      to tailor every response.
                    </p>
                    <div className="flex max-w-lg flex-wrap justify-center gap-2">
                      {MENTOR_STARTERS.map((starter) => (
                        <button
                          key={starter}
                          type="button"
                          onClick={() => setChatInput(starter)}
                          className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-1.5 text-xs font-medium text-[var(--rc-text)] transition hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)]"
                        >
                          {starter}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  activeConvQuery.data.messages.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        'rounded-xl px-4 py-3 text-sm leading-relaxed',
                        m.role === 'USER'
                          ? 'ml-12 whitespace-pre-wrap bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                          : 'mr-12 border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text)]',
                      )}
                    >
                      {m.role === 'ASSISTANT' ? (
                        <div className="space-y-2">
                          <MarkdownRenderer content={m.content} />
                          <div className="flex justify-end border-t border-[var(--rc-border)] pt-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(m.content);
                                  toast({ title: 'Response copied to clipboard' });
                                } catch {
                                  // Clipboard unavailable
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[var(--rc-text-secondary)] transition hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                            >
                              <Copy className="h-3 w-3" />
                              Copy
                            </button>
                          </div>
                        </div>
                      ) : (
                        m.content
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (chatInput.trim()) chatMutation.mutate();
                }}
                className="mt-4 flex gap-2 border-t border-[var(--rc-border)] pt-4"
              >
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Zuno AI to explain a concept or recommend what to revise..."
                  disabled={chatMutation.isPending}
                />
                <Button
                  type="submit"
                  variant="gradient"
                  loading={chatMutation.isPending}
                  disabled={!chatInput.trim()}
                >
                  <Send className="h-4 w-4" />
                  Send
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB G: AI Resource Finder */}
      {activeTab === 'resources' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI Resource Finder</CardTitle>
              <CardDescription>
                Discover search-retrieved documentation, video courses, GitHub repos, and tutorials
                via TinyFish Web Search ({tinyfishQuotaSummary}).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  findResourcesMutation.mutate();
                }}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <Input
                  value={resQuery}
                  onChange={(e) => setResQuery(e.target.value)}
                  placeholder="e.g. Distributed Systems consensus algorithms, PostgreSQL indexing"
                  className="flex-1"
                />
                <Button
                  type="submit"
                  variant="gradient"
                  loading={findResourcesMutation.isPending}
                  disabled={resQuery.trim().length < 2}
                >
                  <Search className="h-4 w-4" />
                  Find Resources
                </Button>
              </form>
            </CardContent>
          </Card>

          {foundResources && (
            <div className="space-y-4">
              {(() => {
                const hasVerified = foundResources.resources.some(
                  (r) =>
                    r.verificationStatus === 'VERIFIED' &&
                    r.verified &&
                    Boolean(getSafeUrl(r.url, false)),
                );
                const hasTinyFishSearchLinks =
                  foundResources.provider === 'tinyfish' &&
                  foundResources.resources.some(
                    (r) =>
                      r.provider === 'tinyfish' &&
                      r.verificationStatus === 'SEARCH_RETRIEVED' &&
                      Boolean(getSafeUrl(r.url, false)),
                  );
                if (hasVerified) {
                  return (
                    <div className="flex items-start gap-2.5 rounded-xl border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] p-4 text-xs text-[var(--rc-success-text)]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-success)]" />
                      <span>{foundResources.verificationNotice}</span>
                    </div>
                  );
                }
                if (hasTinyFishSearchLinks) {
                  return (
                    <div className="flex items-start gap-2.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] p-4 text-xs text-[var(--rc-text)]">
                      <Search className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-primary)]" />
                      <span>{foundResources.verificationNotice}</span>
                    </div>
                  );
                }
                return (
                  <div className="flex items-start gap-2.5 rounded-xl border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] p-4 text-xs text-[var(--rc-warning-text)]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-warning)]" />
                    <span>{foundResources.verificationNotice}</span>
                  </div>
                );
              })()}

              <div className="grid gap-4 md:grid-cols-2">
                {foundResources.resources.map((res, idx) => {
                  const safeUrl = getSafeUrl(res.url, false);
                  const isIndependentlyVerified =
                    res.verificationStatus === 'VERIFIED' &&
                    res.verified &&
                    Boolean(safeUrl);
                  const isTinyFishSearchLink =
                    res.provider === 'tinyfish' &&
                    res.verificationStatus === 'SEARCH_RETRIEVED' &&
                    Boolean(safeUrl);
                  return (
                  <Card key={idx}>
                    <CardContent className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="blue">
                          {RESOURCE_TYPE_LABELS[res.type] || res.type}
                        </Badge>
                        {isIndependentlyVerified ? (
                          <Badge variant="green">Independently Verified</Badge>
                        ) : isTinyFishSearchLink ? (
                          <Badge variant="blue">Search Result · TinyFish</Badge>
                        ) : res.provider === 'tinyfish' ? (
                          <Badge variant="amber">Unverified Link · TinyFish</Badge>
                        ) : (
                          <Badge variant="amber">Unverified AI Suggestion</Badge>
                        )}
                      </div>
                      <h4 className="font-bold text-[var(--rc-text)]">{res.title}</h4>
                      <p className="text-xs text-[var(--rc-text-secondary)]">{res.description}</p>
                      <p className="text-xs text-[var(--rc-text-secondary)]">
                        <strong className="text-[var(--rc-text)]">Why useful:</strong> {res.whyUseful}
                      </p>
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 break-all text-xs font-medium text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)] hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          <span>{safeUrl}</span>
                        </a>
                      ) : (
                        <p className="rounded-lg bg-[var(--rc-bg-secondary)] px-2.5 py-1.5 text-xs text-[var(--rc-text-secondary)]">
                          <strong className="text-[var(--rc-text)]">Search hint:</strong> {res.searchHint}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => saveFoundResourceMutation.mutate(res)}
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          Save to Library
                        </Button>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 text-xs font-semibold text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open Link
                          </a>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
