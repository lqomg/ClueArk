export type ShareLandingRecentDevelopment = {
  id: string;
  title: string;
  summary: string;
};

export type MonitorShareCardMeta = {
  kind: 'topic';
  id: string;
  title: string;
  description: string;
  /** Landing body copy (may be longer than og:description) */
  bodyDescription: string;
  coverImageUrl: string | null;
  isOfficial: boolean;
  sharePath: string;
  openPath: string;
  sourceCount: number;
  developmentCount: number;
  recentDevelopments: ShareLandingRecentDevelopment[];
};

export type DevelopmentShareCardMeta = {
  kind: 'development';
  id: string;
  title: string;
  summary: string;
  /** Landing body summary */
  bodySummary: string;
  whyItMatters: string;
  monitorId: string;
  monitorTitle: string;
  coverImageUrl: string | null;
  isOfficial: boolean;
  sharePath: string;
  openPath: string;
  sourceCount: number;
  evidenceTitles: string[];
};

export type ShareLandingMeta = MonitorShareCardMeta | DevelopmentShareCardMeta;

type ShareUiLocale = 'zh-CN' | 'en' | 'ja' | 'ko';

type ShareUiCopy = {
  htmlLang: string;
  siteName: string;
  watching: string;
  developments: string;
  evidence: string;
  whyItMatters: string;
  noDevelopments: string;
  noEvidence: string;
  metaRow: (devCount: number, sourceCount: number) => string;
  developmentMetaRow: (sourceCount: number) => string;
  developmentsHeading: (count: number) => string;
  slogan: string;
  followHint: string;
  cta: string;
  unavailableTitle: string;
  unavailableBody: string;
  ogTopicFallback: string;
  ogDevelopmentFallback: string;
};

const DEFAULT_OG_IMAGE = 'https://clueark.com/clueark-icon.svg';
const BRAND_ICON_PATH = '/clueark-icon.svg';

const SHARE_UI: Record<ShareUiLocale, ShareUiCopy> = {
  'zh-CN': {
    htmlLang: 'zh-CN',
    siteName: 'ClueArk 观枢',
    watching: '持续关注中',
    developments: '进展',
    evidence: '证据',
    whyItMatters: '为何重要',
    noDevelopments: '暂无进展',
    noEvidence: '暂无证据标题',
    metaRow: (devCount, sourceCount) => `${devCount} 条进展 · ${sourceCount} 个信源`,
    developmentMetaRow: (sourceCount) => `${sourceCount} 个信源`,
    developmentsHeading: (count) => (count > 0 ? `进展（${count}）` : '进展'),
    slogan: '要事不偏，进展可跟，提醒即达',
    followHint: '跟进关注最新消息',
    cta: '在观枢打开',
    unavailableTitle: '内容不可用',
    unavailableBody: '该链接对应的专题或进展不存在，或已删除。',
    ogTopicFallback: '在观枢跟进进展',
    ogDevelopmentFallback: '在观枢查看完整进展与证据',
  },
  en: {
    htmlLang: 'en',
    siteName: 'ClueArk',
    watching: 'Actively monitoring',
    developments: 'Developments',
    evidence: 'Evidence',
    whyItMatters: 'Why it matters',
    noDevelopments: 'No developments yet',
    noEvidence: 'No evidence titles',
    metaRow: (devCount, sourceCount) =>
      `${devCount} developments · ${sourceCount} sources`,
    developmentMetaRow: (sourceCount) => `${sourceCount} sources`,
    developmentsHeading: (count) =>
      count > 0 ? `Developments (${count})` : 'Developments',
    slogan: 'Signal · Context · Alerts',
    followHint: 'Follow the latest updates',
    cta: 'Open in ClueArk',
    unavailableTitle: 'Unavailable',
    unavailableBody: 'This topic or development does not exist, or was deleted.',
    ogTopicFallback: 'Follow developments on ClueArk',
    ogDevelopmentFallback: 'View the full development and evidence on ClueArk',
  },
  ja: {
    htmlLang: 'ja',
    siteName: 'ClueArk',
    watching: '継続ウォッチ中',
    developments: '進展',
    evidence: '根拠',
    whyItMatters: '重要な理由',
    noDevelopments: '進展はまだありません',
    noEvidence: '根拠タイトルはありません',
    metaRow: (devCount, sourceCount) =>
      `進展 ${devCount} 件 · 情報源 ${sourceCount}`,
    developmentMetaRow: (sourceCount) => `情報源 ${sourceCount}`,
    developmentsHeading: (count) => (count > 0 ? `進展（${count}）` : '進展'),
    slogan: '要事を逃さず、進展を追い、必要な時に通知',
    followHint: '最新の動きをフォロー',
    cta: 'ClueArk で開く',
    unavailableTitle: '利用できません',
    unavailableBody: 'このトピックまたは進展は存在しないか、削除されています。',
    ogTopicFallback: 'ClueArk で進展を追跡',
    ogDevelopmentFallback: 'ClueArk で進展と根拠を確認',
  },
  ko: {
    htmlLang: 'ko',
    siteName: 'ClueArk',
    watching: '지속 모니터링 중',
    developments: '진전',
    evidence: '근거',
    whyItMatters: '중요한 이유',
    noDevelopments: '진전 없음',
    noEvidence: '근거 제목 없음',
    metaRow: (devCount, sourceCount) =>
      `진전 ${devCount}건 · 소스 ${sourceCount}개`,
    developmentMetaRow: (sourceCount) => `소스 ${sourceCount}개`,
    developmentsHeading: (count) => (count > 0 ? `진전（${count}）` : '진전'),
    slogan: '놓치지 않고, 따라가고, 필요할 때 알림',
    followHint: '최신 소식을 팔로우하세요',
    cta: 'ClueArk에서 열기',
    unavailableTitle: '사용할 수 없음',
    unavailableBody: '해당 주제 또는 진전이 없거나 삭제되었습니다.',
    ogTopicFallback: 'ClueArk에서 진전 추적',
    ogDevelopmentFallback: 'ClueArk에서 진전과 근거 확인',
  },
};

export function normalizeShareUiLocale(raw?: string | null): ShareUiLocale {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (v.startsWith('zh')) return 'zh-CN';
  if (v.startsWith('ja')) return 'ja';
  if (v.startsWith('ko')) return 'ko';
  if (v.startsWith('en')) return 'en';
  return 'en';
}

export function topicSharePath(monitorId: string): string {
  return `/s/t/${encodeURIComponent(monitorId)}`;
}

export function topicOpenPath(monitorId: string): string {
  return `/app/topics/${encodeURIComponent(monitorId)}`;
}

export function developmentSharePath(developmentId: string): string {
  return `/s/d/${encodeURIComponent(developmentId)}`;
}

export function developmentOpenPath(monitorId: string, developmentId: string): string {
  return `/app/topics/${encodeURIComponent(monitorId)}/developments/${encodeURIComponent(developmentId)}`;
}

export function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function truncateShareDescription(raw: string, max = 180): string {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function absoluteUrl(webBaseUrl: string, path: string): string {
  const base = webBaseUrl.replace(/\/+$/, '') || 'https://clueark.com';
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${p}`;
}

function sharedStyles(): string {
  return `
    :root {
      color-scheme: light;
      --ink: #171717;
      --muted: #525252;
      --faint: #737373;
      --line: #e5e5e5;
      --wash: #fafafa;
      --paper: #ffffff;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh;
      font-family: "PingFang SC", "Noto Sans SC", "Segoe UI", system-ui, sans-serif;
      background: var(--paper); color: var(--ink);
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; }
    .shell { min-height: 100vh; display: flex; flex-direction: column; }
    .main {
      width: min(100%, 40rem); margin: 0 auto;
      padding: 1.75rem 1.25rem 1.25rem; flex: 1;
    }
    .status {
      display: inline-flex; align-items: center; gap: .35rem;
      margin: 0 0 .9rem; padding: .2rem .55rem;
      border: 1px solid var(--line); border-radius: .35rem;
      font-size: .75rem; letter-spacing: .02em; color: var(--muted);
      background: var(--wash);
    }
    .status::before {
      content: ""; width: .45rem; height: .45rem; border-radius: 999px;
      background: #16a34a; flex-shrink: 0;
    }
    .cover {
      width: min(100%, 11rem); max-height: 6.5rem; aspect-ratio: 1.91 / 1;
      object-fit: cover; border: 1px solid var(--line); border-radius: .45rem;
      background: var(--wash); margin: 0 0 1.1rem; display: block;
    }
    .topic-line {
      margin: 0 0 .65rem; font-size: .875rem; color: var(--faint); line-height: 1.4;
    }
    h1 {
      margin: 0 0 .75rem; font-size: clamp(1.55rem, 3.5vw, 2.1rem);
      line-height: 1.18; font-weight: 650; letter-spacing: -.03em;
    }
    .lead {
      margin: 0 0 1.35rem; font-size: 1.02rem; line-height: 1.65; color: var(--muted);
      white-space: pre-wrap;
    }
    .meta-row {
      margin: -.35rem 0 1.25rem; font-size: .875rem; color: var(--faint);
    }
    .section { margin-top: 1.75rem; padding-top: 1.35rem; border-top: 1px solid var(--line); }
    .section h2 {
      margin: 0 0 .85rem; font-size: .8rem; font-weight: 650;
      letter-spacing: .04em; text-transform: uppercase; color: var(--faint);
    }
    .why {
      margin: 0; font-size: .98rem; line-height: 1.6; color: var(--ink);
    }
    ol.dev-list, ul.ev-list {
      margin: 0; padding: 0; list-style: none;
      display: flex; flex-direction: column; gap: 0;
    }
    ol.dev-list li, ul.ev-list li {
      padding: .9rem 0; border-bottom: 1px solid var(--line);
    }
    ol.dev-list li:last-child, ul.ev-list li:last-child { border-bottom: 0; }
    .dev-title {
      margin: 0 0 .35rem; font-size: 1rem; font-weight: 600; line-height: 1.35;
      letter-spacing: -.02em;
    }
    .dev-sum, .ev-title {
      margin: 0; font-size: .9rem; line-height: 1.55; color: var(--muted);
    }
    .ev-title { color: var(--ink); }
    .empty { margin: 0; font-size: .9rem; color: var(--faint); }
    .foot {
      width: min(100%, 40rem); margin: 0 auto;
      padding: 1.35rem 1.25rem 2rem;
      border-top: 1px solid var(--line);
    }
    .foot-row {
      display: flex; flex-wrap: wrap; align-items: center;
      justify-content: space-between; gap: .85rem 1.25rem;
    }
    .foot-copy { min-width: min(100%, 16rem); flex: 1 1 14rem; }
    .foot .brand {
      display: inline-flex; align-items: center; gap: .5rem;
    }
    .foot .brand img {
      width: 1.5rem; height: 1.5rem; border-radius: .35rem; display: block;
    }
    .foot .brand-name {
      font-size: .95rem; font-weight: 650; letter-spacing: -.02em;
    }
    .foot-line {
      margin: .4rem 0 0; font-size: .85rem; line-height: 1.45; color: var(--muted);
    }
    .foot-line .sep { margin: 0 .4rem; color: var(--faint); }
    .foot-line .hint { color: var(--faint); }
    a.cta {
      display: inline-flex; align-items: center; justify-content: center;
      min-height: 2.4rem; padding: 0 1rem; border-radius: .45rem;
      background: var(--ink); color: #fff; text-decoration: none;
      font-size: .9rem; font-weight: 600; letter-spacing: -.01em;
      flex: 0 0 auto;
    }
  `;
}

function renderTopicBody(meta: MonitorShareCardMeta, ui: ShareUiCopy): string {
  const cover = (meta.coverImageUrl || '').trim();
  const coverHtml = cover
    ? `<img class="cover" src="${escapeHtml(cover)}" alt="" />`
    : '';
  const body = meta.bodyDescription.trim() || meta.description.trim();
  const leadHtml = body ? `<p class="lead">${escapeHtml(body)}</p>` : '';
  const count = Math.max(0, Math.floor(Number(meta.developmentCount) || 0));
  const sourceCount = Math.max(0, Math.floor(Number(meta.sourceCount) || 0));
  const items = meta.recentDevelopments ?? [];
  const listHtml =
    items.length === 0
      ? `<p class="empty">${escapeHtml(ui.noDevelopments)}</p>`
      : `<ol class="dev-list">${items
          .map(
            (d) => `<li>
            <p class="dev-title">${escapeHtml(d.title)}</p>
            ${d.summary.trim() ? `<p class="dev-sum">${escapeHtml(d.summary)}</p>` : ''}
          </li>`,
          )
          .join('')}</ol>`;

  return `
    <div class="status">${escapeHtml(ui.watching)}</div>
    ${coverHtml}
    <h1>${escapeHtml(meta.title)}</h1>
    ${leadHtml}
    <p class="meta-row">${escapeHtml(ui.metaRow(count, sourceCount))}</p>
    <section class="section" aria-label="${escapeHtml(ui.developments)}">
      <h2>${escapeHtml(ui.developmentsHeading(count))}</h2>
      ${listHtml}
    </section>`;
}

function renderDevelopmentBody(
  meta: DevelopmentShareCardMeta,
  ui: ShareUiCopy,
): string {
  const cover = (meta.coverImageUrl || '').trim();
  const coverHtml = cover
    ? `<img class="cover" src="${escapeHtml(cover)}" alt="" />`
    : '';
  const body = meta.bodySummary.trim() || meta.summary.trim();
  const leadHtml = body ? `<p class="lead">${escapeHtml(body)}</p>` : '';
  const why = meta.whyItMatters.trim();
  const whyHtml = why
    ? `<section class="section" aria-label="${escapeHtml(ui.whyItMatters)}">
        <h2>${escapeHtml(ui.whyItMatters)}</h2>
        <p class="why">${escapeHtml(why)}</p>
      </section>`
    : '';
  const evidence = meta.evidenceTitles ?? [];
  const evidenceHtml =
    evidence.length === 0
      ? `<p class="empty">${escapeHtml(ui.noEvidence)}</p>`
      : `<ul class="ev-list">${evidence
          .map((t) => `<li><p class="ev-title">${escapeHtml(t)}</p></li>`)
          .join('')}</ul>`;
  const topicLine = meta.monitorTitle.trim()
    ? `<p class="topic-line">${escapeHtml(meta.monitorTitle)}</p>`
    : '';
  const sourceCount = Math.max(0, Math.floor(Number(meta.sourceCount) || 0));

  return `
    <div class="status">${escapeHtml(ui.watching)}</div>
    ${coverHtml}
    ${topicLine}
    <h1>${escapeHtml(meta.title)}</h1>
    ${leadHtml}
    <p class="meta-row">${escapeHtml(ui.developmentMetaRow(sourceCount))}</p>
    ${whyHtml}
    <section class="section" aria-label="${escapeHtml(ui.evidence)}">
      <h2>${escapeHtml(ui.evidence)}</h2>
      ${evidenceHtml}
    </section>`;
}

export function buildShareCardHtml(opts: {
  meta: ShareLandingMeta;
  webBaseUrl: string;
  lang?: string | null;
}): string {
  const { meta, webBaseUrl } = opts;
  const ui = SHARE_UI[normalizeShareUiLocale(opts.lang)];
  const pageUrl = absoluteUrl(webBaseUrl, meta.sharePath);
  const openUrl = absoluteUrl(webBaseUrl, meta.openPath);
  const brandIconUrl = absoluteUrl(webBaseUrl, BRAND_ICON_PATH);
  const imageUrl = (meta.coverImageUrl || '').trim() || DEFAULT_OG_IMAGE;

  const title = meta.title.trim() || ui.siteName;
  const ogDescription =
    meta.kind === 'topic'
      ? meta.description.trim() || ui.ogTopicFallback
      : meta.summary.trim() ||
        truncateShareDescription(meta.bodySummary) ||
        ui.ogDevelopmentFallback;

  const bodyHtml =
    meta.kind === 'topic'
      ? renderTopicBody(meta, ui)
      : renderDevelopmentBody(meta, ui);

  const t = escapeHtml(title);
  const d = escapeHtml(ogDescription);
  const img = escapeHtml(imageUrl);
  const page = escapeHtml(pageUrl);
  const open = escapeHtml(openUrl);
  const site = escapeHtml(ui.siteName);
  const mark = escapeHtml(brandIconUrl);

  return `<!DOCTYPE html>
<html lang="${escapeHtml(ui.htmlLang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${t} · ${site}</title>
  <meta name="description" content="${d}" />
  <link rel="canonical" href="${page}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${site}" />
  <meta property="og:title" content="${t}" />
  <meta property="og:description" content="${d}" />
  <meta property="og:url" content="${page}" />
  <meta property="og:image" content="${img}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${t}" />
  <meta name="twitter:description" content="${d}" />
  <meta name="twitter:image" content="${img}" />
  <style>${sharedStyles()}</style>
</head>
<body>
  <div class="shell">
    <main class="main">
      ${bodyHtml}
    </main>
    <footer class="foot">
      <div class="foot-row">
        <div class="foot-copy">
          <div class="brand">
            <img src="${mark}" alt="" width="24" height="24" />
            <div class="brand-name">${site}</div>
          </div>
          <p class="foot-line">
            <span class="slogan">${escapeHtml(ui.slogan)}</span>
            <span class="sep" aria-hidden="true">·</span>
            <span class="hint">${escapeHtml(ui.followHint)}</span>
          </p>
        </div>
        <a class="cta" href="${open}">${escapeHtml(ui.cta)}</a>
      </div>
    </footer>
  </div>
</body>
</html>`;
}

export function buildShareNotFoundHtml(
  webBaseUrl: string,
  lang?: string | null,
): string {
  const ui = SHARE_UI[normalizeShareUiLocale(lang)];
  return buildShareCardHtml({
    webBaseUrl,
    lang,
    meta: {
      kind: 'topic',
      id: 'not-found',
      title: ui.unavailableTitle,
      description: ui.unavailableBody,
      bodyDescription: ui.unavailableBody,
      coverImageUrl: null,
      isOfficial: false,
      sharePath: '/',
      openPath: '/',
      sourceCount: 0,
      developmentCount: 0,
      recentDevelopments: [],
    },
  });
}
