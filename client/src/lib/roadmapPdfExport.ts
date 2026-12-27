import type { RoadmapFull } from '../pages/RoadmapDetailPage';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportRoadmapAsPrintablePdf(roadmap: RoadmapFull): boolean {
  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) return false;
  win.opener = null;

  const safePercentage = Math.max(
    0,
    Math.min(100, Math.round(Number(roadmap.progress.percentage) || 0)),
  );
  const safeEstimatedHours = Math.max(
    0,
    Math.round((Number(roadmap.progress.totalEstimatedMinutes) || 0) / 60),
  );
  const safeCompletedTopics = Math.max(0, Math.round(Number(roadmap.progress.completedTopics) || 0));
  const safeTotalTopics = Math.max(0, Math.round(Number(roadmap.progress.totalTopics) || 0));

  const sectionsHtml = roadmap.sections
    .map((section, sIdx) => {
      const completed = section.topics.filter((t) => t.status === 'COMPLETED').length;
      const total = section.topics.length;
      const topicsHtml = section.topics
        .map((topic) => {
          const isDone = topic.status === 'COMPLETED';
          const statusLabel =
            topic.status === 'COMPLETED'
              ? 'Done'
              : topic.status === 'IN_PROGRESS'
                ? 'In progress'
                : topic.status === 'ON_HOLD'
                  ? 'On hold'
                  : 'Not started';
          return `
            <tr class="${isDone ? 'done' : ''}">
              <td class="check">${isDone ? '☑' : '☐'}</td>
              <td class="title">${escapeHtml(topic.title)}</td>
              <td class="meta">${escapeHtml(topic.difficulty)}</td>
              <td class="meta">${Math.max(0, Math.round(Number(topic.estimatedMinutes) || 0))}m</td>
              <td class="meta status">${escapeHtml(statusLabel)}</td>
            </tr>`;
        })
        .join('');

      return `
        <section class="section">
          <div class="section-head">
            <h2>${sIdx + 1}. ${escapeHtml(section.title)}</h2>
            <span>${completed}/${total} completed</span>
          </div>
          ${section.description ? `<p class="section-desc">${escapeHtml(section.description)}</p>` : ''}
          <table>
            <thead>
              <tr>
                <th style="width:32px"></th>
                <th>Topic</th>
                <th style="width:92px">Level</th>
                <th style="width:68px">Est.</th>
                <th style="width:92px">Status</th>
              </tr>
            </thead>
            <tbody>${topicsHtml}</tbody>
          </table>
        </section>`;
    })
    .join('');

  const exportedAt = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(roadmap.title)} — RoadCode Export</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 32px;
      background: #fff;
      line-height: 1.45;
    }
    .header {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
    }
    .brand {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #2563eb;
      margin-bottom: 6px;
    }
    h1 { margin: 0 0 6px; font-size: 24px; }
    .desc { margin: 0; font-size: 13px; color: #475569; max-width: 600px; }
    .summary {
      text-align: right;
      min-width: 150px;
      font-size: 12px;
      color: #334155;
    }
    .pct { font-size: 28px; font-weight: 800; color: #2563eb; line-height: 1; margin-bottom: 4px; }
    .bar { height: 6px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin: 8px 0; }
    .bar > span { display: block; height: 100%; background: #2563eb; width: ${safePercentage}%; }
    .section { margin-bottom: 22px; break-inside: avoid; }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 6px;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
    }
    .section-head h2 { margin: 0; font-size: 15px; }
    .section-head span { font-size: 11px; color: #64748b; font-weight: 600; }
    .section-desc { margin: 4px 0 8px; font-size: 12px; color: #475569; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th {
      text-align: left;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #64748b;
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
    }
    td { padding: 6px 8px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
    td.check { font-size: 14px; text-align: center; color: #2563eb; }
    td.meta { color: #64748b; font-size: 11px; white-space: nowrap; }
    tr.done td.title { color: #64748b; text-decoration: line-through; }
    .footer {
      margin-top: 28px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 14px; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">RoadCode Learning Roadmap</div>
      <h1>${escapeHtml(roadmap.title)}</h1>
      ${roadmap.description ? `<p class="desc">${escapeHtml(roadmap.description)}</p>` : ''}
      <p class="desc" style="margin-top:8px">
        <strong>Category:</strong> ${escapeHtml(roadmap.category)} &nbsp;·&nbsp;
        <strong>Difficulty:</strong> ${escapeHtml(roadmap.difficulty)} &nbsp;·&nbsp;
        <strong>Est. Time:</strong> ${safeEstimatedHours}h
      </p>
    </div>
    <div class="summary">
      <div class="pct">${safePercentage}%</div>
      <div class="bar"><span></span></div>
      <div>${safeCompletedTopics} / ${safeTotalTopics} topics done</div>
    </div>
  </div>
  ${sectionsHtml}
  <div class="footer">
    <span>Exported from RoadCode</span>
    <span>${escapeHtml(exportedAt)}</span>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  let printed = false;
  const print = () => {
    if (win.closed || printed) return;
    printed = true;
    win.focus();
    win.print();
  };
  win.addEventListener('load', print, { once: true });
  win.document.close();
  if (win.document.readyState === 'complete') window.setTimeout(print, 0);
  return true;
}
