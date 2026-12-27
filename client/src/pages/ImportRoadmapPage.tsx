import { useUploadSignal } from '../hooks/useUploadSignal';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  IMPORT_MAX_FILE_SIZE_BYTES,
  IMPORT_MONTHLY_LIMIT,
  type Difficulty,
  type ImportRoadmapPreview,
  type ImportedRoadmapData,
} from '@roadcode/shared';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  FileText,
  FileUp,
  FolderUp,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { Progress } from '../components/ui/progress';
import { useToast } from '../hooks/useToast';
import { apiRequest, uploadFormDataWithProgress } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { cn } from '../lib/utils';

const PROCESSING_STAGES = [
  'Uploading document',
  'Extracting document content',
  'Identifying roadmap structure',
  'Building Roadcode roadmap',
  'Ready for review',
] as const;

function swapItems<T>(arr: T[], fromIdx: number, toIdx: number): T[] {
  if (toIdx < 0 || toIdx >= arr.length) return arr;
  const copy = [...arr];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

export function ImportRoadmapPage() {
  const uploadSignal = useUploadSignal();
  const { toast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedModel, setSelectedModel] = useState('');
  const [uploadPercent, setUploadPercent] = useState(0);
  const [stageIndex, setStageIndex] = useState<number>(-1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [previewMeta, setPreviewMeta] = useState<ImportRoadmapPreview['metadata'] | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [draft, setDraft] = useState<ImportedRoadmapData | null>(null);

  const aiStatusQuery = useQuery({
    queryKey: ['ai', 'status'],
    queryFn: () =>
      apiRequest<{
        configured: boolean;
        model: string;
        availableModels: Array<{ id: string; label: string }>;
      }>('/ai/status'),
  });

  const importStatusQuery = useQuery({
    queryKey: ['roadmaps', 'import', 'status'],
    queryFn: () =>
      apiRequest<{
        used: number;
        limit: number | null;
        remaining: number | null;
        unlimited: boolean;
      }>('/roadmaps/import/status'),
  });

  const monthlyLimitReached =
    importStatusQuery.data !== undefined &&
    !importStatusQuery.data.unlimited &&
    (importStatusQuery.data.remaining ?? 0) <= 0;

  useEffect(() => {
    if (aiStatusQuery.data?.model && !selectedModel) {
      setSelectedModel(aiStatusQuery.data.model);
    }
  }, [aiStatusQuery.data?.model, selectedModel]);

  const validateAndSelectFile = (file: File | null | undefined) => {
    setErrorMessage(null);
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setErrorMessage('Unsupported file format. Please upload a .pdf or .docx file.');
      return;
    }
    if (file.size === 0) {
      setErrorMessage('The selected file is empty.');
      return;
    }
    if (file.size > IMPORT_MAX_FILE_SIZE_BYTES) {
      setErrorMessage(
        `File exceeds the ${Math.round(IMPORT_MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB upload limit.`,
      );
      return;
    }
    setSelectedFile(file);
  };

  const extractMutation = useMutation({
    mutationFn: async (file: File) => {
      setErrorMessage(null);
      setUploadPercent(0);
      setStageIndex(0);

      const formData = new FormData();
      formData.append('file', file);
      if (selectedModel) {
        formData.append('model', selectedModel);
      }

      let stageTimer: ReturnType<typeof setInterval> | null = null;
      try {
        const result = await uploadFormDataWithProgress<ImportRoadmapPreview>(
          '/roadmaps/import/preview',
          formData,
          (pct) => {
            setUploadPercent(pct);
            if (pct >= 100) {
              setStageIndex((prev) => (prev < 1 ? 1 : prev));
              if (!stageTimer) {
                stageTimer = setInterval(() => {
                  setStageIndex((prev) => (prev < 3 ? prev + 1 : prev));
                }, 1400);
              }
            }
          },
          uploadSignal(),
        );
        setStageIndex(4);
        return result;
      } finally {
        if (stageTimer) clearInterval(stageTimer);
      }
    },
    onSuccess: (data) => {
      setPreviewMeta(data.metadata);
      setWarnings(data.warnings || []);
      setDraft(data.roadmap);
      queryClient.invalidateQueries({ queryKey: ['roadmaps', 'import', 'status'] });
      toast({
        variant: 'success',
        title: 'Roadmap extracted',
        description: `Review ${data.metadata.sectionsDetected} phases and ${data.metadata.topicsDetected} topics before saving.`,
      });
    },
    onError: (err) => {
      setStageIndex(-1);
      setUploadPercent(0);
      const msg = err instanceof Error ? err.message : 'Failed to extract roadmap.';
      setErrorMessage(msg);
      toast({ variant: 'error', title: 'Import failed', description: msg });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (roadmapDraft: ImportedRoadmapData) =>
      apiRequest<{ id: string }>('/roadmaps/import/confirm', {
        method: 'POST',
        body: JSON.stringify(roadmapDraft),
      }),
    onSuccess: (created) => {
      toast({ variant: 'success', title: 'Roadmap imported and saved!' });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      navigate(`/roadmaps/${created.id}`);
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save roadmap',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const handleReset = () => {
    setDraft(null);
    setPreviewMeta(null);
    setWarnings([]);
    setSelectedFile(null);
    setStageIndex(-1);
    setUploadPercent(0);
    setErrorMessage(null);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/roadmaps"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to My Roadmaps
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold text-navy-900 dark:text-white sm:text-3xl">
            Import Your Existing Roadmap
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Upload your learning roadmap in PDF or DOCX format and let Zuno turn it into an
            interactive learning experience.
          </p>
        </div>
      </div>

      {/* Upload & Processing View */}
      {!draft && (
        <Card className="border-indigo-500/35 dark:border-indigo-500/35">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <FileUp className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Upload PDF or Word Document
              </CardTitle>
              {importStatusQuery.data && (
                <Badge variant={monthlyLimitReached ? 'red' : 'slate'}>
                  {importStatusQuery.data.unlimited
                    ? 'Unlimited imports (Admin)'
                    : `${importStatusQuery.data.used} / ${importStatusQuery.data.limit ?? IMPORT_MONTHLY_LIMIT} imports used this month`}
                </Badge>
              )}
            </div>
            <CardDescription>
              Supported formats: <strong>.pdf</strong> and <strong>.docx</strong> (up to 10 MB).
              Your file is processed securely in a temporary location and deleted immediately after
              extraction.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Drag & Drop Zone */}
            <div
              role="button"
              tabIndex={0}
              aria-label="Upload PDF or DOCX roadmap file"
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                validateAndSelectFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors',
                dragActive
                  ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                  : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-900/40 dark:hover:border-indigo-500/50',
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
              />
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
                <FolderUp className="h-6 w-6" />
              </div>
              <p className="mt-4 text-sm font-semibold text-navy-900 dark:text-white">
                Drag and drop your roadmap file here, or click to browse
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Preserves original phases, topics, nested subtopics, descriptions, and learning order
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                Browse Files
              </Button>
            </div>

            {/* Selected File Pill */}
            {selectedFile && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0F172A]">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900 dark:text-white">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {aiStatusQuery.data?.availableModels &&
                    aiStatusQuery.data.availableModels.length > 1 && (
                      <Select
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value)}
                        aria-label="AI model"
                        className="h-9 w-44 text-xs"
                        disabled={extractMutation.isPending}
                      >
                        {aiStatusQuery.data.availableModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </Select>
                    )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={extractMutation.isPending}
                    onClick={() => setSelectedFile(null)}
                    aria-label="Remove selected file"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="gradient"
                    disabled={extractMutation.isPending || monthlyLimitReached}
                    onClick={() => extractMutation.mutate(selectedFile)}
                  >
                    {extractMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Extract &amp; Preview
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Processing Stages */}
            {extractMutation.isPending && stageIndex >= 0 && (
              <div className="space-y-3 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-4 dark:border-indigo-500/30 dark:bg-indigo-950/20">
                <div className="flex items-center justify-between text-xs font-semibold text-navy-900 dark:text-slate-100">
                  <span>{PROCESSING_STAGES[stageIndex]}</span>
                  <span>{stageIndex === 0 ? `${uploadPercent}%` : `Step ${stageIndex + 1} / 5`}</span>
                </div>
                <Progress
                  value={
                    stageIndex === 0
                      ? Math.max(8, Math.round(uploadPercent * 0.25))
                      : Math.min(95, (stageIndex + 1) * 20)
                  }
                />
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
                  {PROCESSING_STAGES.map((label, idx) => {
                    const done = idx < stageIndex;
                    const active = idx === stageIndex;
                    return (
                      <div
                        key={label}
                        className={cn(
                          'flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium',
                          done
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : active
                              ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-900 dark:text-blue-300'
                              : 'text-slate-400 dark:text-slate-500',
                        )}
                      >
                        {done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : active ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                        ) : (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                        )}
                        <span className="truncate">{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {monthlyLimitReached && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="font-semibold">Monthly import limit reached</p>
                  <p className="mt-0.5 text-xs leading-relaxed">
                    You have used all {importStatusQuery.data?.limit ?? IMPORT_MONTHLY_LIMIT}{' '}
                    roadmap imports for this month. Your quota resets at the start of next month.
                  </p>
                </div>
              </div>
            )}

            {/* Error State */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <div>
                  <p className="font-semibold">Import could not be completed</p>
                  <p className="mt-0.5 text-xs leading-relaxed">{errorMessage}</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Interactive Preview & Editor */}
      {draft && (
        <div className="space-y-5">
          {/* Top Action & Metadata Bar */}
          <Card className="border-indigo-500/45 dark:border-indigo-500/45">
            <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="green">Ready for Review</Badge>
                  {previewMeta && (
                    <Badge variant="blue">
                      {previewMeta.fileType.toUpperCase()}
                      {previewMeta.pageCount ? ` · ${previewMeta.pageCount} pages` : ''}
                    </Badge>
                  )}
                  <Badge variant="slate">
                    {draft.sections.length} phases ·{' '}
                    {draft.sections.reduce((acc, s) => acc + s.topics.length, 0)} topics
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Review and edit any extracted details below. Nothing is saved until you click{' '}
                  <strong>Confirm &amp; Create Roadmap</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleReset}
                  disabled={confirmMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="gradient"
                  disabled={confirmMutation.isPending || !draft.title.trim()}
                  onClick={() => confirmMutation.mutate(draft)}
                >
                  {confirmMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Confirm & Create Roadmap'
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Extraction Warnings */}
          {warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>Extraction Notes for Review</span>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Roadmap Metadata Editor */}
          <Card>
            <CardHeader>
              <CardTitle>Roadmap Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="import-title">Roadmap Title</Label>
                  <Input
                    id="import-title"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="import-category">Category</Label>
                  <Input
                    id="import-category"
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="import-difficulty">Difficulty</Label>
                  <Select
                    id="import-difficulty"
                    value={draft.difficulty}
                    onChange={(e) =>
                      setDraft({ ...draft, difficulty: e.target.value as Difficulty })
                    }
                  >
                    <option value="BEGINNER">BEGINNER</option>
                    <option value="INTERMEDIATE">INTERMEDIATE</option>
                    <option value="ADVANCED">ADVANCED</option>
                    <option value="EXPERT">EXPERT</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="import-days">Target Duration (days)</Label>
                  <Input
                    id="import-days"
                    type="number"
                    min={1}
                    max={1825}
                    value={draft.targetDurationDays}
                    onChange={(e) =>
                      setDraft({ ...draft, targetDurationDays: Number(e.target.value) || 60 })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="import-minutes">Daily Study (min)</Label>
                  <Input
                    id="import-minutes"
                    type="number"
                    min={15}
                    max={720}
                    value={draft.dailyStudyMinutes}
                    onChange={(e) =>
                      setDraft({ ...draft, dailyStudyMinutes: Number(e.target.value) || 90 })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="import-desc">Description</Label>
                <Textarea
                  id="import-desc"
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </div>
            </CardContent>
          </Card>

          {/* Phases & Topics Editor */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                Extracted Phases &amp; Topics
              </h2>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setDraft({
                    ...draft,
                    sections: [
                      ...draft.sections,
                      {
                        title: `New Phase ${draft.sections.length + 1}`,
                        phaseLabel: `Phase ${draft.sections.length + 1}`,
                        description: '',
                        topics: [
                          {
                            title: 'New Topic',
                            description: '',
                            difficulty: draft.difficulty,
                            priority: 'MEDIUM',
                            estimatedMinutes: 60,
                            prerequisites: [],
                            learningObjectives: [],
                            subtopics: [],
                            recommendedResources: [],
                          },
                        ],
                      },
                    ],
                  })
                }
              >
                <Plus className="h-4 w-4" />
                Add Phase
              </Button>
            </div>

            {draft.sections.map((section, sIdx) => (
              <Card key={sIdx} className="border-slate-200 dark:border-slate-800">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-1 items-center gap-2 min-w-[220px]">
                      <Badge variant="blue" className="shrink-0">
                        {section.phaseLabel || `Phase ${sIdx + 1}`}
                      </Badge>
                      <Input
                        value={section.title}
                        aria-label={`Phase ${sIdx + 1} title`}
                        onChange={(e) => {
                          const next = [...draft.sections];
                          next[sIdx] = { ...section, title: e.target.value };
                          setDraft({ ...draft, sections: next });
                        }}
                        className="font-semibold"
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={sIdx === 0}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            sections: swapItems(draft.sections, sIdx, sIdx - 1),
                          })
                        }
                        title="Move phase up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={sIdx === draft.sections.length - 1}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            sections: swapItems(draft.sections, sIdx, sIdx + 1),
                          })
                        }
                        title="Move phase down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      {draft.sections.length > 1 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              sections: draft.sections.filter((_, idx) => idx !== sIdx),
                            })
                          }
                          title="Remove phase"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  {section.topics.map((topic, tIdx) => (
                    <div
                      key={tIdx}
                      className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-400">
                          {tIdx + 1}.
                        </span>
                        <Input
                          value={topic.title}
                          aria-label={`Topic ${tIdx + 1} title`}
                          onChange={(e) => {
                            const nextSections = [...draft.sections];
                            const nextTopics = [...section.topics];
                            nextTopics[tIdx] = { ...topic, title: e.target.value };
                            nextSections[sIdx] = { ...section, topics: nextTopics };
                            setDraft({ ...draft, sections: nextSections });
                          }}
                          className="flex-1 bg-white dark:bg-[#0F172A]"
                        />
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={tIdx === 0}
                            onClick={() => {
                              const nextSections = [...draft.sections];
                              nextSections[sIdx] = {
                                ...section,
                                topics: swapItems(section.topics, tIdx, tIdx - 1),
                              };
                              setDraft({ ...draft, sections: nextSections });
                            }}
                            title="Move topic up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={tIdx === section.topics.length - 1}
                            onClick={() => {
                              const nextSections = [...draft.sections];
                              nextSections[sIdx] = {
                                ...section,
                                topics: swapItems(section.topics, tIdx, tIdx + 1),
                              };
                              setDraft({ ...draft, sections: nextSections });
                            }}
                            title="Move topic down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          {section.topics.length > 1 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                const nextSections = [...draft.sections];
                                nextSections[sIdx] = {
                                  ...section,
                                  topics: section.topics.filter((_, idx) => idx !== tIdx),
                                };
                                setDraft({ ...draft, sections: nextSections });
                              }}
                              title="Remove topic"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Subtopics */}
                      <div className="space-y-1.5 pl-5">
                        {topic.subtopics.map((sub, stIdx) => (
                          <div key={stIdx} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                            <Input
                              value={sub}
                              aria-label={`Subtopic ${stIdx + 1}`}
                              onChange={(e) => {
                                const nextSections = [...draft.sections];
                                const nextTopics = [...section.topics];
                                const nextSubs = [...topic.subtopics];
                                nextSubs[stIdx] = e.target.value;
                                nextTopics[tIdx] = { ...topic, subtopics: nextSubs };
                                nextSections[sIdx] = { ...section, topics: nextTopics };
                                setDraft({ ...draft, sections: nextSections });
                              }}
                              className="h-8 bg-white text-xs dark:bg-[#0F172A]"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                const nextSections = [...draft.sections];
                                const nextTopics = [...section.topics];
                                nextTopics[tIdx] = {
                                  ...topic,
                                  subtopics: topic.subtopics.filter((_, idx) => idx !== stIdx),
                                };
                                nextSections[sIdx] = { ...section, topics: nextTopics };
                                setDraft({ ...draft, sections: nextSections });
                              }}
                              title="Remove subtopic"
                            >
                              <X className="h-3 w-3 text-slate-400" />
                            </Button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const nextSections = [...draft.sections];
                            const nextTopics = [...section.topics];
                            nextTopics[tIdx] = {
                              ...topic,
                              subtopics: [...topic.subtopics, 'New subtopic'],
                            };
                            nextSections[sIdx] = { ...section, topics: nextTopics };
                            setDraft({ ...draft, sections: nextSections });
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          <Plus className="h-3 w-3" />
                          Add subtopic
                        </button>
                      </div>
                    </div>
                  ))}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const nextSections = [...draft.sections];
                      nextSections[sIdx] = {
                        ...section,
                        topics: [
                          ...section.topics,
                          {
                            title: 'New Topic',
                            description: '',
                            difficulty: draft.difficulty,
                            priority: 'MEDIUM',
                            estimatedMinutes: 60,
                            prerequisites: [],
                            learningObjectives: [],
                            subtopics: [],
                            recommendedResources: [],
                          },
                        ],
                      };
                      setDraft({ ...draft, sections: nextSections });
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Topic to Phase
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
