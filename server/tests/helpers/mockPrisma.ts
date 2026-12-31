import crypto from 'node:crypto';

type AnyRecord = Record<string, any>;

function uuid(): string {
  return crypto.randomUUID();
}

function clone<T>(v: T): T {
  return structuredClone(v);
}

function matchesWhere(row: AnyRecord, where?: AnyRecord): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'AND' && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (key === 'OR' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    const val = row[key];
    if (cond === undefined) continue;
    if (key === 'fileKey_action' && typeof cond === 'object' && cond !== null) {
      if (row.fileKey !== cond.fileKey || row.action !== cond.action) return false;
      continue;
    }
    if (key === 'userId_platform' && typeof cond === 'object' && cond !== null) {
      if (row.userId !== cond.userId || row.platform !== cond.platform) return false;
      continue;
    }
    if (cond instanceof Date) {
      if (!val || new Date(val).getTime() !== cond.getTime()) return false;
      continue;
    }
    if (cond === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }
    if (typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
      if ('in' in cond && Array.isArray(cond.in)) {
        if (!cond.in.includes(val)) return false;
      }
      if ('not' in cond) {
        if (cond.not === null) {
          if (val === null || val === undefined) return false;
        } else if (val === cond.not) {
          return false;
        }
      }
      if ('gte' in cond) {
        if (cond.gte instanceof Date) {
          if (!val || new Date(val).getTime() < cond.gte.getTime()) return false;
        } else if (typeof cond.gte === 'number') {
          if (typeof val !== 'number' || val < cond.gte) return false;
        }
      }
      if ('gt' in cond) {
        if (cond.gt instanceof Date) {
          if (!val || new Date(val).getTime() <= cond.gt.getTime()) return false;
        } else if (typeof cond.gt === 'number') {
          if (typeof val !== 'number' || val <= cond.gt) return false;
        }
      }
      if ('lte' in cond) {
        if (cond.lte instanceof Date) {
          if (!val || new Date(val).getTime() > cond.lte.getTime()) return false;
        } else if (typeof cond.lte === 'number') {
          if (typeof val !== 'number' || val > cond.lte) return false;
        }
      }
      if ('lt' in cond) {
        if (cond.lt instanceof Date) {
          if (!val || new Date(val).getTime() >= cond.lt.getTime()) return false;
        } else if (typeof cond.lt === 'number') {
          if (typeof val !== 'number' || val >= cond.lt) return false;
        }
      }
      if ('equals' in cond && cond.equals instanceof Date) {
        if (!val || new Date(val).getTime() !== cond.equals.getTime()) return false;
      } else if ('equals' in cond) {
        const hay = String(val ?? '');
        const needle = String(cond.equals ?? '');
        if (cond.mode === 'insensitive') {
          if (hay.toLowerCase() !== needle.toLowerCase()) return false;
        } else if (hay !== needle) {
          return false;
        }
      }
      if ('contains' in cond) {
        const hay = String(val ?? '');
        const needle = String(cond.contains ?? '');
        if (cond.mode === 'insensitive') {
          if (!hay.toLowerCase().includes(needle.toLowerCase())) return false;
        } else if (!hay.includes(needle)) {
          return false;
        }
      }
      continue;
    }
    if (val !== cond) return false;
  }
  return true;
}

function applySelect(row: AnyRecord, select?: AnyRecord): AnyRecord {
  if (!select) return clone(row);
  const out: AnyRecord = {};
  for (const [k, v] of Object.entries(select)) {
    if (v === true) out[k] = clone(row[k]);
  }
  return out;
}

function applyOrderBy(rows: AnyRecord[], orderBy?: AnyRecord | AnyRecord[]): AnyRecord[] {
  if (!orderBy) return rows;
  const list = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const rule of list) {
      const [field, dir] = Object.entries(rule)[0];
      const av = a[field];
      const bv = b[field];
      const cmp =
        av instanceof Date && bv instanceof Date
          ? av.getTime() - bv.getTime()
          : typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av ?? '').localeCompare(String(bv ?? ''));
      if (cmp !== 0) return dir === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

export function createMockPrisma() {
  const db: Record<string, AnyRecord[]> = {
    user: [],
    session: [],
    authChallenge: [],
    clerkWebhookEvent: [],
    securityAuditEvent: [],
    recoveryCode: [],
    userPreferences: [],
    roadmap: [],
    section: [],
    topic: [],
    resource: [],
    studySession: [],
    studyPlan: [],
    studyPlanItem: [],
    quiz: [],
    quizQuestion: [],
    quizAttempt: [],
    chatConversation: [],
    chatMessage: [],
    externalActivityProfile: [],
    consentRecord: [],
    dataNominee: [],
    grievanceTicket: [],
    adminAuditLog: [],
    aIUsageLog: [],
    platformSetting: [],
    roadmapAttachment: [],
    roadmapReaction: [],
    roadmapFeedback: [],
    note: [],
    companyPack: [],
    guardianConsentGrant: [],
    storageCleanupJob: [],
  };

  function hydrate(model: string, row: AnyRecord, include?: AnyRecord, select?: AnyRecord): AnyRecord {
    const base = select ? applySelect(row, select) : clone(row);
    const rels = include ?? select;
    if (!rels) return base;

    if (model === 'session' && rels.user) {
      const u = db.user.find((x) => x.id === row.userId);
      base.user = u ? applySelect(u, rels.user.select) : null;
    }

    if (model === 'user') {
      if (rels.recoveryCodes) {
        base.recoveryCodes = db.recoveryCode
          .filter((rc) => rc.userId === row.id && matchesWhere(rc, rels.recoveryCodes.where))
          .map(clone);
      }
      if (rels.roadmaps) {
        base.roadmaps = applyOrderBy(
          db.roadmap.filter((r) => r.userId === row.id),
          rels.roadmaps.orderBy,
        ).map((r) => hydrate('roadmap', r, rels.roadmaps.include, rels.roadmaps.select));
      }
      if (rels.topics) {
        base.topics = db.topic
          .filter((t) => t.userId === row.id && matchesWhere(t, rels.topics.where))
          .map((t) => (rels.topics.select ? applySelect(t, rels.topics.select) : clone(t)));
      }
      if (rels.studySessions) {
        base.studySessions = applyOrderBy(
          db.studySession.filter((s) => s.userId === row.id),
          rels.studySessions.orderBy,
        ).map((s) => (rels.studySessions.select ? applySelect(s, rels.studySessions.select) : clone(s)));
      }
      if (rels._count) {
        base._count = {
          roadmaps: db.roadmap.filter((r) => r.userId === row.id).length,
          topics: db.topic.filter((t) => t.userId === row.id).length,
          resources: db.resource.filter((r) => r.userId === row.id).length,
          studySessions: db.studySession.filter((s) => s.userId === row.id).length,
          grievanceTickets: db.grievanceTicket.filter((g) => g.userId === row.id).length,
        };
      }
    }

    if (model === 'adminAuditLog' && rels.actor) {
      const u = db.user.find((x) => x.id === row.actorId);
      base.actor = u ? applySelect(u, rels.actor.select) : null;
    }

    if (model === 'aIUsageLog' && rels.user) {
      const u = db.user.find((x) => x.id === row.userId);
      base.user = u ? applySelect(u, rels.user.select) : null;
    }

    if (model === 'grievanceTicket' && rels.user) {
      const u = db.user.find((x) => x.id === row.userId);
      base.user = u ? applySelect(u, rels.user.select) : null;
    }

    if (model === 'note' && rels.user) {
      const u = db.user.find((x) => x.id === row.userId);
      base.user = u ? applySelect(u, rels.user.select) : null;
    }

    if (model === 'roadmap') {
      if (rels.user) {
        const u = db.user.find((x) => x.id === row.userId);
        base.user = u ? applySelect(u, rels.user.select) : null;
      }
      if (rels.topics) {
        const tops = db.topic
          .filter((t) => t.roadmapId === row.id)
          .map((t) => (rels.topics.select ? applySelect(t, rels.topics.select) : clone(t)));
        base.topics = tops;
      }
      if (rels.sections) {
        const secs = applyOrderBy(
          db.section.filter((s) => s.roadmapId === row.id),
          rels.sections.orderBy,
        ).map((s) => hydrate('section', s, rels.sections.include, rels.sections.select));
        base.sections = secs;
      }
      if (rels.resources) {
        base.resources = applyOrderBy(
          db.resource.filter((r) => r.roadmapId === row.id),
          rels.resources.orderBy,
        ).map(clone);
      }
      if (rels._count) {
        base._count = {
          sections: db.section.filter((s) => s.roadmapId === row.id).length,
          resources: db.resource.filter((r) => r.roadmapId === row.id).length,
        };
      }
    }

    if (model === 'section') {
      if (rels.roadmap) {
        const rm = db.roadmap.find((r) => r.id === row.roadmapId);
        base.roadmap = rm ? applySelect(rm, rels.roadmap.select) : null;
      }
      if (rels.topics) {
        base.topics = applyOrderBy(
          db.topic.filter((t) => t.sectionId === row.id),
          rels.topics.orderBy,
        ).map((t) => hydrate('topic', t, rels.topics.include, rels.topics.select));
      }
    }

    if (model === 'topic') {
      if (rels.resources) {
        base.resources = db.resource.filter((r) => r.topicId === row.id).map(clone);
      }
      if (rels.roadmap) {
        const rm = db.roadmap.find((r) => r.id === row.roadmapId);
        base.roadmap = rm ? applySelect(rm, rels.roadmap.select) : null;
      }
    }

    if (model === 'resource') {
      if (rels.user) {
        const u = db.user.find((x) => x.id === row.userId);
        base.user = u ? applySelect(u, rels.user.select) : null;
      }
      if (rels.roadmap) {
        const rm = db.roadmap.find((r) => r.id === row.roadmapId);
        base.roadmap = rm ? applySelect(rm, rels.roadmap.select) : null;
      }
      if (rels.topic) {
        const t = db.topic.find((x) => x.id === row.topicId);
        base.topic = t ? applySelect(t, rels.topic.select) : null;
      }
    }

    if (model === 'studySession') {
      if (rels.roadmap) {
        const rm = db.roadmap.find((r) => r.id === row.roadmapId);
        base.roadmap = rm ? applySelect(rm, rels.roadmap.select) : null;
      }
      if (rels.topic) {
        const t = db.topic.find((x) => x.id === row.topicId);
        base.topic = t ? applySelect(t, rels.topic.select) : null;
      }
    }

    if (model === 'studyPlan') {
      if (rels.roadmap) {
        const rm = db.roadmap.find((r) => r.id === row.roadmapId);
        base.roadmap = rm ? applySelect(rm, rels.roadmap.select) : null;
      }
      if (rels.items) {
        base.items = applyOrderBy(
          db.studyPlanItem.filter((i) => i.studyPlanId === row.id),
          rels.items.orderBy,
        ).map((i) => hydrate('studyPlanItem', i, rels.items.include));
      }
    }

    if (model === 'studyPlanItem' && rels.topic) {
      const t = db.topic.find((x) => x.id === row.topicId);
      base.topic = t ? applySelect(t, rels.topic.select) : null;
    }

    if (model === 'quiz') {
      if (rels.questions) {
        base.questions = applyOrderBy(
          db.quizQuestion.filter((q) => q.quizId === row.id),
          rels.questions.orderBy,
        ).map((question) => applySelect(question, rels.questions.select));
      }
      if (rels.attempts) {
        base.attempts = applyOrderBy(
          db.quizAttempt.filter((a) => a.quizId === row.id),
          rels.attempts.orderBy,
        )
          .slice(0, rels.attempts.take ?? 100)
          .map((attempt) => {
            const result = clone(attempt);
            if (rels.attempts.omit?.answers) delete result.answers;
            return result;
          });
      }
      if (rels.roadmap) {
        const rm = db.roadmap.find((r) => r.id === row.roadmapId);
        base.roadmap = rm ? applySelect(rm, rels.roadmap.select) : null;
      }
      if (rels.topic) {
        const t = db.topic.find((x) => x.id === row.topicId);
        base.topic = t ? applySelect(t, rels.topic.select) : null;
      }
    }

    if (model === 'chatConversation') {
      if (rels.messages) {
        base.messages = applyOrderBy(
          db.chatMessage.filter((m) => m.conversationId === row.id),
          rels.messages.orderBy,
        )
          .slice(0, rels.messages.take ?? 100)
          .map(clone);
      }
      if (rels.roadmap) {
        const rm = db.roadmap.find((r) => r.id === row.roadmapId);
        base.roadmap = rm ? applySelect(rm, rels.roadmap.select) : null;
      }
    }

    return base;
  }

  function matchesModel(model: string, row: AnyRecord, where?: AnyRecord) {
    if (model === 'guardianConsentGrant' && where?.guardian) {
      const guardian = db.user.find((user) => user.id === row.guardianId);
      if (!guardian || !matchesWhere(guardian, where.guardian)) return false;
    }
    return matchesWhere(row, where);
  }

  function makeModel(model: string) {
    return {
      async findUnique(args: AnyRecord) {
        const row = db[model].find((r) => matchesModel(model, r, args.where));
        if (!row) return null;
        return hydrate(model, row, args.include, args.select);
      },
      async findUniqueOrThrow(args: AnyRecord) {
        const row = db[model].find((r) => matchesModel(model, r, args.where));
        if (!row) {
          const error = new Error('Record not found') as Error & { code: string };
          error.code = 'P2025';
          throw error;
        }
        return hydrate(model, row, args.include, args.select);
      },
      async findFirst(args: AnyRecord = {}) {
        let rows = db[model].filter((r) => matchesModel(model, r, args.where));
        rows = applyOrderBy(rows, args.orderBy);
        if (args.skip) rows = rows.slice(args.skip);
        if (rows.length === 0) return null;
        return hydrate(model, rows[0], args.include, args.select);
      },
      async findMany(args: AnyRecord = {}) {
        let rows = db[model].filter((r) => matchesModel(model, r, args.where));
        rows = applyOrderBy(rows, args.orderBy);
        if (args.skip) rows = rows.slice(args.skip);
        if (args.take) rows = rows.slice(0, args.take);
        return rows.map((r) => hydrate(model, r, args.include, args.select));
      },
      async count(args: AnyRecord = {}) {
        return db[model].filter((r) => matchesModel(model, r, args.where)).length;
      },
      async createMany(args: AnyRecord) {
        const rows = Array.isArray(args.data) ? args.data : [args.data];
        let count = 0;
        for (const data of rows) {
          if (model === 'clerkWebhookEvent' && args.skipDuplicates &&
              db[model].some((row) => row.eventId === data.eventId)) continue;
          if (model === 'storageCleanupJob' && args.skipDuplicates &&
              db[model].some((row) => row.fileKey === data.fileKey && row.action === data.action)) continue;
          const record = model === 'storageCleanupJob'
            ? { attempts: 0, ...clone(data) }
            : clone(data);
          db[model].push(record);
          count++;
        }
        return { count };
      },
      async create(args: AnyRecord) {
        const now = new Date();
        const data = clone(args.data);

        // Extract nested creates
        const nestedQuestions = model === 'quiz' ? data.questions?.create : undefined;
        const nestedPlanItems = model === 'studyPlan' ? data.items?.create : undefined;
        if (model === 'quiz') delete data.questions;
        if (model === 'studyPlan') delete data.items;

        // Defaults per model
        const defaults: AnyRecord = {
          id: data.id || uuid(),
          createdAt: data.createdAt || now,
          updatedAt: data.updatedAt || now,
        };
        if (model === 'user') {
          defaults.name = data.name ?? '';
          defaults.course = data.course ?? '';
          defaults.department = data.department ?? '';
          defaults.role = data.role ?? 'USER';
          defaults.status = data.status ?? 'ACTIVE';
          defaults.lastActiveAt = data.lastActiveAt ?? null;
          defaults.suspendedAt = data.suspendedAt ?? null;
          defaults.suspendedReason = data.suspendedReason ?? '';
        }
        if (model === 'roadmap') {
          defaults.lastActivityAt = data.lastActivityAt || now;
          defaults.isFeatured = data.isFeatured ?? false;
          defaults.moderationStatus = data.moderationStatus ?? 'NONE';
          defaults.moderationReason = data.moderationReason ?? '';
          defaults.clonedFromId = data.clonedFromId ?? null;
        }
        if (model === 'resource') {
          defaults.verified = data.verified ?? false;
          defaults.moderationStatus = data.moderationStatus ?? 'NONE';
          defaults.moderationReason = data.moderationReason ?? '';
        }
        if (model === 'topic') {
          defaults.actualMinutes = data.actualMinutes ?? 0;
          defaults.estimatedMinutes = data.estimatedMinutes ?? 60;
          defaults.learningObjectives = data.learningObjectives ?? [];
          defaults.subtopics = data.subtopics ?? [];
          defaults.prerequisites = data.prerequisites ?? [];
        }
        if (model === 'userPreferences') {
          defaults.dailyGoalMinutes = data.dailyGoalMinutes ?? 60;
          defaults.preferredDifficulty = data.preferredDifficulty ?? 'INTERMEDIATE';
          defaults.learningStyle =
            data.learningStyle ?? 'Balanced theory and hands-on projects';
          defaults.showAiPanel = data.showAiPanel ?? true;
          defaults.compactSidebar = data.compactSidebar ?? false;
          defaults.aiRequestsToday = data.aiRequestsToday ?? 0;
          defaults.aiRequestsResetAt = data.aiRequestsResetAt ?? now;
          defaults.tinyfishRequestsUsed = data.tinyfishRequestsUsed ?? 0;
          defaults.tinyfishRequestsResetAt = data.tinyfishRequestsResetAt ?? now;
        }
        if (model === 'authChallenge') {
          defaults.purpose = 'LEGACY_CLERK_VERIFY';
          defaults.failedAttempts = 0;
        }
        if (model === 'storageCleanupJob') defaults.attempts = 0;
        if (model === 'studyPlan') defaults.version = data.version ?? 0;
        if (model === 'studySession') {
          defaults.startedAt = data.startedAt || now;
          defaults.durationMinutes = data.durationMinutes ?? 0;
        }

        const record = { ...defaults, ...data };
        db[model].push(record);

        if (Array.isArray(nestedQuestions)) {
          for (const q of nestedQuestions) {
            db.quizQuestion.push({ id: uuid(), quizId: record.id, ...clone(q) });
          }
        }
        if (Array.isArray(nestedPlanItems)) {
          for (const item of nestedPlanItems) {
            db.studyPlanItem.push({
              id: uuid(),
              studyPlanId: record.id,
              createdAt: now,
              updatedAt: now,
              ...clone(item),
            });
          }
        }

        return hydrate(model, record, args.include, args.select);
      },
      async update(args: AnyRecord) {
        const idx = db[model].findIndex((r) => matchesModel(model, r, args.where));
        if (idx === -1) {
          const err: any = new Error('Record not found');
          err.code = 'P2025';
          throw err;
        }
        const current = db[model][idx];
        const next = { ...current, updatedAt: new Date() };
        for (const [k, v] of Object.entries(args.data || {})) {
          if (v && typeof v === 'object' && 'increment' in v) {
            next[k] = Number(next[k] || 0) + Number((v as any).increment);
          } else {
            next[k] = v && typeof v === 'object' && 'decrement' in v
              ? Number(next[k] || 0) - Number(v.decrement)
              : clone(v);
          }
        }
        db[model][idx] = next;
        return hydrate(model, next, args.include, args.select);
      },
      async updateMany(args: AnyRecord) {
        let count = 0;
        for (let i = 0; i < db[model].length; i++) {
          if (matchesModel(model, db[model][i], args.where)) {
            const next = { ...db[model][i], updatedAt: new Date() };
            for (const [k, v] of Object.entries(args.data || {})) {
              if (v && typeof v === 'object' && 'increment' in v) {
                next[k] = Number(next[k] || 0) + Number((v as any).increment);
              } else {
                next[k] = v && typeof v === 'object' && 'decrement' in v
                  ? Number(next[k] || 0) - Number(v.decrement)
                  : clone(v);
              }
            }
            db[model][i] = next;
            count++;
          }
        }
        return { count };
      },
      async upsert(args: AnyRecord) {
        const existing = db[model].find((r) => matchesModel(model, r, args.where));
        if (existing) {
          return this.update({
            where: args.where,
            data: args.update,
            include: args.include,
            select: args.select,
          });
        }
        return this.create({
          data: args.create,
          include: args.include,
          select: args.select,
        });
      },
      async delete(args: AnyRecord) {
        const idx = db[model].findIndex((r) => matchesModel(model, r, args.where));
        if (idx === -1) {
          const err: any = new Error('Record not found');
          err.code = 'P2025';
          throw err;
        }
        const [removed] = db[model].splice(idx, 1);

        // Cascade cleanup for relational integrity
        if (model === 'roadmap') {
          db.section = db.section.filter((s) => s.roadmapId !== removed.id);
          db.topic = db.topic.filter((t) => t.roadmapId !== removed.id);
          db.roadmapAttachment = db.roadmapAttachment.filter((a) => a.roadmapId !== removed.id);
        }
        if (model === 'section') {
          db.topic = db.topic.filter((t) => t.sectionId !== removed.id);
        }
        if (model === 'chatConversation') {
          db.chatMessage = db.chatMessage.filter((m) => m.conversationId !== removed.id);
        }
        if (model === 'user') {
          const uid = removed.id;
          for (const table of [
            'session',
            'authChallenge',
            'recoveryCode',
            'userPreferences',
            'roadmap',
            'topic',
            'resource',
            'roadmapAttachment',
            'roadmapReaction',
            'roadmapFeedback',
            'note',
            'companyPack',
            'studySession',
            'studyPlan',
            'quiz',
            'quizAttempt',
            'chatConversation',
            'externalActivityProfile',
            'consentRecord',
            'dataNominee',
            'grievanceTicket',
          ]) {
            db[table] = db[table].filter((r) => r.userId !== uid);
          }
        }
        return clone(removed);
      },
      async deleteMany(args: AnyRecord = {}) {
        const before = db[model].length;
        db[model] = db[model].filter((r) => !matchesModel(model, r, args.where));
        return { count: before - db[model].length };
      },
      async groupBy(args: AnyRecord = {}) {
        const byField = Array.isArray(args.by) ? args.by[0] : args.by;
        const rows = db[model].filter((r) => matchesModel(model, r, args.where));
        const counts = new Map<any, number>();
        for (const r of rows) {
          const key = r[byField];
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return Array.from(counts.entries()).map(([key, count]) => ({
          [byField]: key,
          _count: { _all: count },
          ...(args._min?.company ? { _min: { company: rows.find((row) => row[byField] === key)?.company } } : {}),
        }));
      },
    };
  }

  const client: AnyRecord = {
    $disconnect: async () => undefined,
    $transaction: async (arg: any) => {
      if (typeof arg === 'function') {
        return arg(client);
      }
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      throw new Error('Unsupported transaction');
    },
    reset: () => {
      for (const k of Object.keys(db)) {
        db[k] = [];
      }
    },
  };

  for (const model of Object.keys(db)) {
    client[model] = makeModel(model);
  }

  return client;
}
