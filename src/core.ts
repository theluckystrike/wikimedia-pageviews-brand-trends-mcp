import type { FetchText } from './types.js';

export const REPO = 'wikimedia-pageviews-brand-trends-mcp';
export const BASE_URL = 'https://wikimedia.org/api/rest_v1/metrics/pageviews';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

function fmtDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export function defaultDateRange(days = 30, now = new Date()): { start: string; end: string } {
  const endD = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const startD = new Date(endD.getTime() - (days - 1) * 86400000);
  return { start: fmtDate(startD), end: fmtDate(endD) };
}

function normalizeYmd(val: string, label: string): string {
  const clean = val.trim().replace(/-/g, '');
  if (!/^\d{8}$/.test(clean)) {
    throw new InputError(`${label} must be YYYYMMDD or YYYY-MM-DD (got "${val}").`);
  }
  return clean;
}

function sanitizeProject(project?: string): string {
  const p = (project ?? 'en.wikipedia').trim().toLowerCase().replace(/\.org$/, '');
  if (!/^[a-z0-9.-]{2,40}$/.test(p)) {
    throw new InputError(`Invalid Wikimedia project "${project}". Example: "en.wikipedia", "de.wikipedia".`);
  }
  return p;
}

function encodeArticle(article: string): string {
  const clean = article.trim().replace(/\s+/g, '_');
  if (!clean) throw new InputError('article title cannot be empty.');
  return encodeURIComponent(clean);
}

interface PerArticleItem {
  project: string;
  article: string;
  granularity: string;
  timestamp: string;
  access: string;
  agent: string;
  views: number;
}

export async function getArticlePageviews(
  fetchText: FetchText,
  args: {
    article: string;
    project?: string;
    start?: string;
    end?: string;
    granularity?: 'daily' | 'monthly';
    access?: 'all-access' | 'desktop' | 'mobile-app' | 'mobile-web';
    agent?: 'user' | 'all-agents' | 'spider' | 'automated';
  }
): Promise<Record<string, unknown> & { summary: string }> {
  const project = sanitizeProject(args.project);
  const access = args.access ?? 'all-access';
  const agent = args.agent ?? 'user';
  const granularity = args.granularity ?? 'daily';
  const def = defaultDateRange(30);
  const start = args.start ? normalizeYmd(args.start, 'start') : def.start;
  const end = args.end ? normalizeYmd(args.end, 'end') : def.end;
  if (start > end) throw new InputError('start date must be on or before end date.');

  const encoded = encodeArticle(args.article);
  const url = `${BASE_URL}/per-article/${encodeURIComponent(project)}/${access}/${agent}/${encoded}/${granularity}/${start}/${end}`;
  const raw = await fetchText(url, { cacheTtl: 1800 });
  const parsed = JSON.parse(raw) as { items?: PerArticleItem[] };
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  const total = items.reduce((s, x) => s + (x.views || 0), 0);
  const avg = items.length ? Math.round(total / items.length) : 0;
  const peak = items.reduce<PerArticleItem | null>((best, x) => (!best || x.views > best.views ? x : best), null);

  let trendPct: number | null = null;
  if (items.length >= 2) {
    const mid = Math.floor(items.length / 2);
    const firstHalf = items.slice(0, mid).reduce((s, x) => s + x.views, 0);
    const secondHalf = items.slice(mid).reduce((s, x) => s + x.views, 0);
    if (firstHalf > 0) {
      trendPct = Math.round(((secondHalf - firstHalf) / firstHalf) * 1000) / 10;
    }
  }

  return {
    summary: `${args.article.trim()} on ${project} (${start}..${end}): ${total.toLocaleString('en-US')} total views, avg ${avg.toLocaleString('en-US')}/${granularity === 'daily' ? 'day' : 'month'}, peak ${peak ? `${peak.views.toLocaleString('en-US')} on ${peak.timestamp.slice(0, 8)}` : 'n/a'}.`,
    project,
    article: args.article.trim().replace(/\s+/g, '_'),
    access,
    agent,
    granularity,
    start,
    end,
    total_views: total,
    average_views: avg,
    peak_period: peak ? { date: peak.timestamp.slice(0, 8), views: peak.views } : null,
    half_over_half_trend_pct: trendPct,
    series: items.map((x) => ({ date: x.timestamp.slice(0, 8), views: x.views })),
    source: url,
  };
}

export async function getTopViewedArticles(
  fetchText: FetchText,
  args: {
    year?: number;
    month?: number;
    day?: number;
    project?: string;
    access?: 'all-access' | 'desktop' | 'mobile-app' | 'mobile-web';
    exclude_system?: boolean;
    limit?: number;
  }
): Promise<Record<string, unknown> & { summary: string }> {
  const project = sanitizeProject(args.project);
  const access = args.access ?? 'all-access';
  const now = new Date();
  const yest = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 2));
  const year = String(args.year ?? yest.getUTCFullYear());
  const month = String(args.month ?? yest.getUTCMonth() + 1).padStart(2, '0');
  const day = args.day ? String(args.day).padStart(2, '0') : String(yest.getUTCDate()).padStart(2, '0');
  const excludeSystem = args.exclude_system ?? true;
  const limit = Math.min(Math.max(args.limit ?? 25, 1), 100);

  const url = `${BASE_URL}/top/${encodeURIComponent(project)}/${access}/${year}/${month}/${day}`;
  const raw = await fetchText(url, { cacheTtl: 3600 });
  const parsed = JSON.parse(raw) as { items?: Array<{ articles?: Array<{ article: string; views: number; rank: number }> }> };
  const rawArticles = parsed.items?.[0]?.articles ?? [];
  const filtered = excludeSystem
    ? rawArticles.filter((a) => a.article !== 'Main_Page' && !a.article.startsWith('Special:') && !a.article.startsWith('Wikipedia:'))
    : rawArticles;
  const top = filtered.slice(0, limit);

  return {
    summary: `Top ${top.length} viewed articles on ${project} for ${year}-${month}-${day}: #1 ${top[0]?.article ?? 'n/a'} (${top[0]?.views?.toLocaleString('en-US') ?? 0} views).`,
    project,
    access,
    date: `${year}-${month}-${day}`,
    exclude_system: excludeSystem,
    articles: top,
    source: url,
  };
}

export async function compareBrandAttention(
  fetchText: FetchText,
  args: {
    articles: string[];
    project?: string;
    start?: string;
    end?: string;
    access?: 'all-access' | 'desktop' | 'mobile-app' | 'mobile-web';
  }
): Promise<Record<string, unknown> & { summary: string }> {
  if (!Array.isArray(args.articles) || args.articles.length < 2 || args.articles.length > 6) {
    throw new InputError('articles must contain between 2 and 6 Wikipedia article titles to compare.');
  }
  const project = sanitizeProject(args.project);
  const def = defaultDateRange(30);
  const start = args.start ? normalizeYmd(args.start, 'start') : def.start;
  const end = args.end ? normalizeYmd(args.end, 'end') : def.end;

  const results = await Promise.all(
    args.articles.map(async (article) => {
      try {
        const res = await getArticlePageviews(fetchText, {
          article,
          project,
          start,
          end,
          access: args.access ?? 'all-access',
          agent: 'user',
          granularity: 'daily',
        });
        return {
          article: res.article as string,
          total_views: res.total_views as number,
          average_daily_views: res.average_views as number,
          peak_period: res.peak_period,
          half_over_half_trend_pct: res.half_over_half_trend_pct as number | null,
          error: null,
        };
      } catch (e) {
        return {
          article: article.trim().replace(/\s+/g, '_'),
          total_views: 0,
          average_daily_views: 0,
          peak_period: null,
          half_over_half_trend_pct: null,
          error: e instanceof Error ? e.message : String(e),
        };
      }
    })
  );

  const combinedTotal = results.reduce((s, r) => s + r.total_views, 0);
  const ranked = results
    .map((r) => ({
      ...r,
      attention_share_pct: combinedTotal > 0 ? Math.round((r.total_views / combinedTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.total_views - a.total_views);

  const leader = ranked[0];
  return {
    summary: `Brand attention comparison (${start}..${end} on ${project}): ${leader.article} leads with ${leader.attention_share_pct}% share (${leader.total_views.toLocaleString('en-US')} of ${combinedTotal.toLocaleString('en-US')} combined views).`,
    project,
    start,
    end,
    combined_views: combinedTotal,
    rankings: ranked,
    source: BASE_URL,
  };
}

export async function getProjectTotalViews(
  fetchText: FetchText,
  args: {
    project?: string;
    start?: string;
    end?: string;
    granularity?: 'daily' | 'monthly';
    access?: 'all-access' | 'desktop' | 'mobile-app' | 'mobile-web';
    agent?: 'user' | 'all-agents' | 'spider' | 'automated';
  }
): Promise<Record<string, unknown> & { summary: string }> {
  const project = sanitizeProject(args.project);
  const access = args.access ?? 'all-access';
  const agent = args.agent ?? 'user';
  const granularity = args.granularity ?? 'daily';
  const def = defaultDateRange(14);
  const start = args.start ? normalizeYmd(args.start, 'start') : def.start;
  const end = args.end ? normalizeYmd(args.end, 'end') : def.end;
  if (start > end) throw new InputError('start date must be on or before end date.');

  const url = `${BASE_URL}/aggregate/${encodeURIComponent(project)}/${access}/${agent}/${granularity}/${start}00/${end}00`;
  const raw = await fetchText(url, { cacheTtl: 3600 });
  const parsed = JSON.parse(raw) as { items?: Array<{ timestamp: string; views: number }> };
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  const total = items.reduce((s, x) => s + (x.views || 0), 0);
  const avg = items.length ? Math.round(total / items.length) : 0;

  return {
    summary: `${project} aggregate ${granularity} views (${start}..${end}): ${total.toLocaleString('en-US')} total, avg ${avg.toLocaleString('en-US')} per period.`,
    project,
    access,
    agent,
    granularity,
    start,
    end,
    total_views: total,
    average_views: avg,
    series: items.map((x) => ({ date: x.timestamp.slice(0, 8), views: x.views })),
    source: url,
  };
}

export async function getTopCountriesByViews(
  fetchText: FetchText,
  args: {
    year?: number;
    month?: number;
    project?: string;
    access?: 'all-access' | 'desktop' | 'mobile-app' | 'mobile-web';
    limit?: number;
  }
): Promise<Record<string, unknown> & { summary: string }> {
  const project = sanitizeProject(args.project);
  const access = args.access ?? 'all-access';
  const now = new Date();
  // Default to two months ago to guarantee complete monthly Wikimedia rollups
  const ref = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1));
  const year = String(args.year ?? ref.getUTCFullYear());
  const month = String(args.month ?? ref.getUTCMonth() + 1).padStart(2, '0');
  const limit = Math.min(Math.max(args.limit ?? 25, 1), 100);

  const url = `${BASE_URL}/top-by-country/${encodeURIComponent(project)}/${access}/${year}/${month}`;
  const raw = await fetchText(url, { cacheTtl: 86400 });
  const parsed = JSON.parse(raw) as {
    items?: Array<{ countries?: Array<{ country: string; views: string; rank: number; views_ceil: number }> }>;
  };
  const countries = (parsed.items?.[0]?.countries ?? []).slice(0, limit);
  const leader = countries[0];

  return {
    summary: `Top ${countries.length} countries on ${project} for ${year}-${month}: #1 ${leader?.country ?? 'n/a'} (views ceiling ${leader?.views_ceil?.toLocaleString('en-US') ?? 0}).`,
    project,
    access,
    period: `${year}-${month}`,
    countries,
    source: url,
  };
}
