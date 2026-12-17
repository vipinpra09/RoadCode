import type { GeneratedRoadmap } from '@zuno/shared';
import { Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Input, Textarea } from '../ui/input';

export function RoadmapPreviewEditor({
  draft,
  onChange,
  onSave,
  onRegenerate,
  onCancel,
  saving = false,
  regenerating = false,
  badgeLabel = 'Editable Preview — Not Saved Yet',
}: {
  draft: GeneratedRoadmap;
  onChange: (next: GeneratedRoadmap) => void;
  onSave: () => void;
  onRegenerate?: () => void;
  onCancel: () => void;
  saving?: boolean;
  regenerating?: boolean;
  badgeLabel?: string;
}) {
  const updateTopic = (
    sIdx: number,
    tIdx: number,
    patch: Partial<GeneratedRoadmap['sections'][number]['topics'][number]>,
  ) => {
    const sections = draft.sections.map((s, si) =>
      si !== sIdx
        ? s
        : {
            ...s,
            topics: s.topics.map((t, ti) => (ti !== tIdx ? t : { ...t, ...patch })),
          },
    );
    onChange({ ...draft, sections });
  };

  const removeTopic = (sIdx: number, tIdx: number) => {
    const sections = draft.sections.map((s, si) =>
      si !== sIdx
        ? s
        : { ...s, topics: s.topics.filter((_, ti) => ti !== tIdx) },
    );
    onChange({ ...draft, sections });
  };

  const addTopic = (sIdx: number) => {
    const sections = draft.sections.map((s, si) =>
      si !== sIdx
        ? s
        : {
            ...s,
            topics: [
              ...s.topics,
              {
                title: 'New Custom Topic',
                description: 'Edit description and objectives before saving.',
                difficulty: draft.difficulty,
                priority: 'MEDIUM' as const,
                estimatedMinutes: 60,
                prerequisites: [],
                learningObjectives: [],
                subtopics: [],
                recommendedResources: [],
              },
            ],
          },
    );
    onChange({ ...draft, sections });
  };

  const addSection = () => {
    const nextNum = draft.sections.length + 1;
    onChange({
      ...draft,
      sections: [
        ...draft.sections,
        {
          title: `New Phase ${nextNum}`,
          phaseLabel: `Phase ${nextNum}`,
          description: '',
          topics: [
            {
              title: 'New Topic',
              description: 'Add topic description and objectives.',
              difficulty: draft.difficulty,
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
  };

  const removeSection = (sIdx: number) => {
    if (draft.sections.length <= 1) return;
    onChange({
      ...draft,
      sections: draft.sections.filter((_, i) => i !== sIdx),
    });
  };

  return (
    <Card className="border-blue-200 shadow-elevated">
      <CardHeader className="border-b border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge variant="violet" className="mb-2">
              {badgeLabel}
            </Badge>
            <CardTitle>Review &amp; Customize Before Saving</CardTitle>
          </div>
          <div className="flex flex-wrap gap-2">
            {onRegenerate && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRegenerate}
                loading={regenerating}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={onCancel}>
              <X className="h-3.5 w-3.5" />
              Cancel
            </Button>
            <Button variant="gradient" size="sm" onClick={onSave} loading={saving}>
              <Save className="h-3.5 w-3.5" />
              Save Roadmap
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Roadmap Title
            </label>
            <Input
              value={draft.title}
              onChange={(e) => onChange({ ...draft, title: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Category
            </label>
            <Input
              value={draft.category}
              onChange={(e) => onChange({ ...draft, category: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Description
          </label>
          <Textarea
            value={draft.description}
            onChange={(e) => onChange({ ...draft, description: e.target.value })}
          />
        </div>

        <div className="space-y-4">
          {draft.sections.map((section, sIdx) => (
            <div
              key={sIdx}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex-1 space-y-2 sm:flex sm:gap-2 sm:space-y-0">
                  <Input
                    value={section.phaseLabel || ''}
                    onChange={(e) => {
                      const sections = draft.sections.map((s, i) =>
                        i === sIdx ? { ...s, phaseLabel: e.target.value } : s,
                      );
                      onChange({ ...draft, sections });
                    }}
                    placeholder="Phase label"
                    className="sm:w-44 bg-white"
                  />
                  <Input
                    value={section.title}
                    onChange={(e) => {
                      const sections = draft.sections.map((s, i) =>
                        i === sIdx ? { ...s, title: e.target.value } : s,
                      );
                      onChange({ ...draft, sections });
                    }}
                    className="bg-white font-semibold"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => addTopic(sIdx)}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Topic
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => removeSection(sIdx)}
                    disabled={draft.sections.length <= 1}
                    title="Remove phase"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2.5">
                {section.topics.map((topic, tIdx) => (
                  <div
                    key={tIdx}
                    className="rounded-xl border border-slate-200 bg-white p-3.5"
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <Input
                            value={topic.title}
                            onChange={(e) =>
                              updateTopic(sIdx, tIdx, { title: e.target.value })
                            }
                            className="flex-1 font-medium"
                          />
                          <Input
                            type="number"
                            min={10}
                            value={topic.estimatedMinutes}
                            onChange={(e) =>
                              updateTopic(sIdx, tIdx, {
                                estimatedMinutes: Number(e.target.value) || 30,
                              })
                            }
                            className="w-24"
                            title="Estimated minutes"
                          />
                        </div>
                        <Input
                          value={topic.description}
                          onChange={(e) =>
                            updateTopic(sIdx, tIdx, { description: e.target.value })
                          }
                          placeholder="Topic description"
                          className="text-xs text-slate-600"
                        />
                        {topic.subtopics.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {topic.subtopics.map((st, stIdx) => (
                              <Badge key={stIdx} variant="slate">
                                {st}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeTopic(sIdx, tIdx)}
                        disabled={section.topics.length <= 1}
                        aria-label="Remove topic"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <Button type="button" variant="outline" size="sm" onClick={addSection}>
          <Plus className="h-3.5 w-3.5" />
          Add Phase
        </Button>
      </CardContent>
    </Card>
  );
}
