import { describe, expect, it } from 'vitest';
import {
  roadmapFeedbackInputSchema,
  toggleShareCardSchema,
  type ShareProgressCardData,
} from '@roadcode/shared';
import { renderShareProgressBadgeSvg } from '../src/services/roadmapShare.service.js';

describe('roadmapShare & roadmapCommunity helpers', () => {
  it('renders a valid, escaped SVG badge for shareable progress cards', () => {
    const sample: ShareProgressCardData = {
      slug: 'abc123def456',
      roadmapId: '00000000-0000-0000-0000-000000000001',
      title: 'DSA <Graphs> & Trees Mastery Track With Extra Long Title',
      description: 'Core DSA prep',
      category: 'DSA',
      difficulty: 'INTERMEDIATE',
      ownerUsername: 'alice',
      ownerName: 'Alice',
      progress: {
        totalTopics: 20,
        completedTopics: 15,
        inProgressTopics: 2,
        onHoldTopics: 0,
        notStartedTopics: 3,
        percentage: 75,
        totalEstimatedMinutes: 1200,
        totalActualMinutes: 900,
      },
      sections: [],
      isPublicRoadmap: true,
      updatedAt: new Date().toISOString(),
    };

    const svg = renderShareProgressBadgeSvg(sample);
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('RoadCode');
    expect(svg).toContain('75%');
    expect(svg).toContain('&lt;Graphs&gt; &amp; Trees');
    expect(svg).not.toContain('<Graphs>');
    expect(svg).toContain('#2563EB');
  });

  it('uses emerald color when progress hits 100%', () => {
    const sample: ShareProgressCardData = {
      slug: 'done-slug',
      roadmapId: '00000000-0000-0000-0000-000000000002',
      title: 'OS Notes',
      description: '',
      category: 'CS Core',
      difficulty: 'BEGINNER',
      ownerUsername: 'bob',
      ownerName: 'Bob',
      progress: {
        totalTopics: 10,
        completedTopics: 10,
        inProgressTopics: 0,
        onHoldTopics: 0,
        notStartedTopics: 0,
        percentage: 100,
        totalEstimatedMinutes: 600,
        totalActualMinutes: 600,
      },
      sections: [],
      isPublicRoadmap: false,
      updatedAt: new Date().toISOString(),
    };

    const svg = renderShareProgressBadgeSvg(sample);
    expect(svg).toContain('#10B981');
    expect(svg).toContain('100%');
  });

  it('validates feedback and share card toggle schemas', () => {
    const parsedFeedback = roadmapFeedbackInputSchema.safeParse({
      perceivedDifficulty: 'ADVANCED',
      hoursSpent: 42,
      comment: 'Great sequence of problems.',
    });
    expect(parsedFeedback.success).toBe(true);

    const badHours = roadmapFeedbackInputSchema.safeParse({
      hoursSpent: 5000,
    });
    expect(badHours.success).toBe(false);

    expect(toggleShareCardSchema.safeParse({ enabled: true }).success).toBe(true);
    expect(toggleShareCardSchema.safeParse({ enabled: 'yes' }).success).toBe(false);
  });
});
