# ROADCODE — AI-Powered Learning Roadmap & Progress Management Platform

> **Your journey. Your progress.**  
> **Learn smarter. Build faster.**

ROADCODE is a full-stack personal learning operating system built with React, TypeScript, Tailwind CSS, Express.js, Prisma, PostgreSQL, and server-side Gemini AI integration.

---

## Core Features

- **Username + Password Authentication Only**: No email address, phone number, OTP, or OAuth login required. Passwords and one-time recovery codes use **Argon2id** when available, with a **PBKDF2-SHA256 (600,000 iterations)** fallback. Sessions use HTTP-only cookies, CSRF protection, Helmet headers, and rate limiting.
- **Hierarchical Roadmap Management**: Roadmaps → Sections/Phases → Topics → Subtopics, Notes, & Resources, with `@dnd-kit` drag-and-drop reordering and dynamically derived completion percentages.
- **Zuno AI Workspace (Gemini API)**:
  - **Roadmap Generator** with Zod-validated structured JSON and an editable preview before saving.
  - **Roadmap Improver** proposing upgrades without overwriting existing roadmaps unconfirmed.
  - **Progress Analyst** grounded strictly in real database records.
  - **AI Study Planner** generating schedules from pending topics.
  - **AI Knowledge Tester** with MCQ, True/False, and Short-Answer grading and weak-area detection.
  - **AI Learning Mentor** with persisted conversation history and roadmap context.
  - **AI Resource Finder** with explicit unverified indicators and search hints.
- **Study Planner & Live Timer**: Start/pause/finish live study sessions, log manual hours, and manage daily scheduled plans with missed-session rescheduling.
- **Progress Analytics**: Recharts visualizations for weekly/monthly study hours, topic completion trends, roadmap progress, learning streaks, and an activity heatmap (`7d`, `30d`, `90d`, `all`).
- **Resource Library**: Organize documentation, YouTube videos, courses, articles, GitHub repositories, and books per roadmap or topic.

