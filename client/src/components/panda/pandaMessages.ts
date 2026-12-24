import type { PandaEventPayload, PandaMessage, PandaProgressSnapshot } from './types';

const recentMessageHistory: string[] = [];
const MAX_HISTORY = 6;

function pickNonRepeating(pool: string[]): string {
  if (pool.length === 0) return 'Ready to learn together?';
  if (pool.length === 1) return pool[0];

  const unseen = pool.filter((msg) => !recentMessageHistory.includes(msg));
  const candidates = unseen.length > 0 ? unseen : pool;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];

  recentMessageHistory.push(chosen);
  if (recentMessageHistory.length > MAX_HISTORY) {
    recentMessageHistory.shift();
  }
  return chosen;
}

export function resetPandaMessageHistory(): void {
  recentMessageHistory.length = 0;
}

export function getTimeOfDayGreeting(userName?: string): string {
  const hour = new Date().getHours();
  const suffix = userName ? `, ${userName}` : '';
  if (hour < 12) return `Good morning${suffix}! Ready to learn something new today?`;
  if (hour < 17) return `Good afternoon${suffix}! Let's make steady progress.`;
  return `Good evening${suffix}! Even one focused topic counts.`;
}

export function buildPandaMessage(
  event: PandaEventPayload,
  progress: PandaProgressSnapshot | null,
): PandaMessage {
  const id = `${event.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (event.message) {
    return {
      id,
      text: event.message,
      tone:
        event.type === 'ROADMAP_COMPLETED' || event.type === 'MILESTONE_5'
          ? 'celebration'
          : event.type === 'STREAK_MISSED'
            ? 'encouraging'
            : event.type === 'INACTIVE'
              ? 'sleep'
              : 'happy',
      badge: event.badge,
      createdAt: Date.now(),
    };
  }

  switch (event.type) {
    case 'LOGIN':
      return {
        id,
        text: getTimeOfDayGreeting(event.userName),
        tone: 'happy',
        createdAt: Date.now(),
      };

    case 'OPEN_DASHBOARD': {
      const pool = [
        getTimeOfDayGreeting(event.userName),
        progress && progress.currentStreakDays > 0
          ? `${progress.currentStreakDays}-day streak going strong! What's next?`
          : "Welcome back! Let's take one small step today.",
        progress && progress.overallPercentage >= 50
          ? `${progress.overallPercentage}% overall progress — nice momentum!`
          : 'Glad to see you here. Pick one topic and dive in.',
      ];
      return {
        id,
        text: pickNonRepeating(pool),
        tone: 'happy',
        createdAt: Date.now(),
      };
    }

    case 'TOPIC_COMPLETED': {
      const pool = [
        'Great job! Keep going!',
        'Another milestone unlocked!',
        "You're making progress!",
        "That was impressive! What's next?",
        event.contextTitle
          ? `"${event.contextTitle}" done — nice focus!`
          : 'Topic checked off. Bamboo snack earned!',
      ];
      return {
        id,
        text: pickNonRepeating(pool),
        tone: 'happy',
        createdAt: Date.now(),
      };
    }

    case 'MILESTONE_5': {
      const countLabel = progress?.completedTopics
        ? `${progress.completedTopics} topics`
        : '5 topics';
      const pool = [
        `${countLabel} completed! That consistency is paying off!`,
        'Five down! Special celebration dance unlocked!',
        `Whoa — ${countLabel} mastered! Keep that calm momentum.`,
      ];
      return {
        id,
        text: pickNonRepeating(pool),
        tone: 'celebration',
        badge: event.badge || `${countLabel} milestone`,
        createdAt: Date.now(),
      };
    }

    case 'ROADMAP_STARTED': {
      const pool = [
        event.contextTitle
          ? `Excited to start "${event.contextTitle}" with you!`
          : 'Fresh roadmap! Let’s map out step one.',
        'New journey started! I packed extra bamboo.',
        'Great goal! One topic at a time adds up fast.',
      ];
      return {
        id,
        text: pickNonRepeating(pool),
        tone: 'happy',
        createdAt: Date.now(),
      };
    }

    case 'ROADMAP_COMPLETED': {
      const pool = [
        'YOU DID IT!',
        'Roadmap completed!',
        'One more step towards becoming a better developer!',
        "You've mastered another learning milestone!",
      ];
      return {
        id,
        text: event.contextTitle
          ? `YOU DID IT! "${event.contextTitle}" is 100% complete!`
          : pickNonRepeating(pool),
        tone: 'celebration',
        badge: event.badge || 'Roadmap Mastered',
        createdAt: Date.now(),
      };
    }

    case 'STREAK_MISSED': {
      const pool = [
        "It's okay. Every expert starts somewhere.",
        "One missed day doesn't erase your progress.",
        'Ready to start again?',
      ];
      return {
        id,
        text: pickNonRepeating(pool),
        tone: 'encouraging',
        createdAt: Date.now(),
      };
    }

    case 'INACTIVE':
      return {
        id,
        text: "Taking a little break? I'll be here when you return.",
        tone: 'sleep',
        createdAt: Date.now(),
      };

    case 'WAKE_UP': {
      const pool = [
        'Welcome back! Stretched and ready to learn.',
        'Oh hey! Feeling refreshed and ready when you are.',
        'Good to have you back! Ready for a calm session?',
      ];
      return {
        id,
        text: pickNonRepeating(pool),
        tone: 'neutral',
        createdAt: Date.now(),
      };
    }
  }
}

export function getContextualIdleMessage(
  progress: PandaProgressSnapshot | null,
): string {
  if (!progress) {
    return getTimeOfDayGreeting();
  }
  if (progress.completedTopics === 0) {
    return "Let's take one small step today.";
  }
  if (progress.currentStreakDays >= 7) {
    return `${progress.currentStreakDays}-day streak! Calm consistency wins.`;
  }
  if (progress.overallPercentage >= 80) {
    return `${progress.overallPercentage}% done — the finish line is close!`;
  }
  if (progress.inProgressTopics > 0) {
    return `${progress.inProgressTopics} topic${progress.inProgressTopics === 1 ? '' : 's'} in progress. Pick up where you left off!`;
  }
  return pickNonRepeating([
    getTimeOfDayGreeting(),
    `${progress.completedTopics} topics mastered so far. Keep going!`,
    "I'm cheering for your next study session.",
  ]);
}
