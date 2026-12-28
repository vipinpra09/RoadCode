import { zodResolver } from '@hookform/resolvers/zod';
import { createRoadmapSchema, type CreateRoadmapInput } from '@roadcode/shared';
import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input, Label, Select, Textarea } from '../ui/input';

export function CreateRoadmapDialog({
  open,
  onClose,
  onSubmit,
  initialValues,
  titleText = 'Create Learning Roadmap',
  submitLabel = 'Create Roadmap',
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: CreateRoadmapInput) => Promise<void>;
  initialValues?: Partial<CreateRoadmapInput>;
  titleText?: string;
  submitLabel?: string;
  loading?: boolean;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<
    z.input<typeof createRoadmapSchema>,
    unknown,
    z.output<typeof createRoadmapSchema>
  >({
    resolver: zodResolver(createRoadmapSchema),
    defaultValues: {
      title: '',
      description: '',
      url: '',
      category: 'Software Engineering',
      difficulty: 'BEGINNER',
      targetDurationDays: 60,
      dailyStudyMinutes: 60,
      visibility: 'PRIVATE',
      status: 'ACTIVE',
      targetCompletionDate: null,
    },
  });

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      reset({
        title: initialValues?.title || '',
        description: initialValues?.description || '',
        url: initialValues?.url || '',
        category: initialValues?.category || 'Software Engineering',
        difficulty: initialValues?.difficulty || 'BEGINNER',
        targetDurationDays: initialValues?.targetDurationDays ?? 60,
        dailyStudyMinutes: initialValues?.dailyStudyMinutes ?? 60,
        visibility: initialValues?.visibility || 'PRIVATE',
        status: initialValues?.status || 'ACTIVE',
        targetCompletionDate: initialValues?.targetCompletionDate ?? null,
      });
    }
    wasOpenRef.current = open;
  }, [open, initialValues, reset]);

  return (
    <Dialog open={open} onClose={onClose} title={titleText} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <Label htmlFor="rm-title">Roadmap Title</Label>
          <Input
            id="rm-title"
            placeholder="e.g. Full-Stack TypeScript Mastery"
            {...register('title')}
          />
          {errors.title && (
            <p className="mt-1 text-xs text-[var(--rc-error)]">{errors.title.message}</p>
          )}
        </div>

        <div>
          <Label htmlFor="rm-desc">Description</Label>
          <Textarea
            id="rm-desc"
            placeholder="What is the goal and scope of this roadmap?"
            {...register('description')}
          />
        </div>

        <div>
          <Label htmlFor="rm-url">Link URL (optional)</Label>
          <Input
            id="rm-url"
            type="url"
            placeholder="https://docs.example.com/roadmap"
            {...register('url')}
          />
          {errors.url && (
            <p className="mt-1 text-xs text-[var(--rc-error)]">{errors.url.message}</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="rm-cat">Category</Label>
            <Input
              id="rm-cat"
              placeholder="e.g. Machine Learning, Backend"
              {...register('category')}
            />
            {errors.category && (
              <p className="mt-1 text-xs text-[var(--rc-error)]">{errors.category.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="rm-diff">Difficulty Level</Label>
            <Select id="rm-diff" {...register('difficulty')}>
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="ADVANCED">Advanced</option>
              <option value="EXPERT">Expert</option>
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="rm-dur">Target Duration (days)</Label>
            <Input
              id="rm-dur"
              type="number"
              min={1}
              max={1825}
              {...register('targetDurationDays', {
                setValueAs: (v) => (v === '' || v === null ? null : Number(v)),
              })}
            />
          </div>

          <div>
            <Label htmlFor="rm-daily">Daily Available Study Time (mins)</Label>
            <Input
              id="rm-daily"
              type="number"
              min={10}
              max={960}
              {...register('dailyStudyMinutes', {
                setValueAs: (v) => (v === '' || v === null ? null : Number(v)),
              })}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="rm-vis">Visibility</Label>
            <Select id="rm-vis" {...register('visibility')}>
              <option value="PRIVATE">Private (Only you)</option>
              <option value="PUBLIC">Public (Share in Explore)</option>
            </Select>
          </div>

          <div>
            <Label htmlFor="rm-status">Status</Label>
            <Select id="rm-status" {...register('status')}>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="COMPLETED">Completed</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="gradient" loading={loading}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
