import { describe, expect, it } from 'vitest';
import {
  compareBrandAttention,
  defaultDateRange,
  getArticlePageviews,
  getProjectTotalViews,
  getTopCountriesByViews,
  getTopViewedArticles,
  InputError,
} from '../src/core.js';
import { USER_AGENT } from '../src/fetch-node.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const OPENAI_SERIES = JSON.stringify({
  items: [
    { project: 'en.wikipedia', article: 'OpenAI', granularity: 'daily', timestamp: '2026110100', access: 'all-access', agent: 'user', views: 10000 },
    { project: 'en.wikipedia', article: 'OpenAI', granularity: 'daily', timestamp: '2026110200', access: 'all-access', agent: 'user', views: 15000 },
  ],
});

const ANTHROPIC_SERIES = JSON.stringify({
  items: [
    { project: 'en.wikipedia', article: 'Anthropic', granularity: 'daily', timestamp: '2026110100', access: 'all-access', agent: 'user', views: 5000 },
    { project: 'en.wikipedia', article: 'Anthropic', granularity: 'daily', timestamp: '2026110200', access: 'all-access', agent: 'user', views: 5000 },
  ],
});

const TOP_ARTICLES = JSON.stringify({
  items: [
    {
      articles: [
        { article: 'Main_Page', views: 4000000, rank: 1 },
        { article: 'Special:Search', views: 900000, rank: 2 },
        { article: 'OpenAI', views: 250000, rank: 3 },
        { article: 'Nvidia', views: 180000, rank: 4 },
      ],
    },
  ],
});

const AGGREGATE_JSON = JSON.stringify({
  items: [
    { timestamp: '2026110100', views: 250000000 },
    { timestamp: '2026110200', views: 260000000 },
  ],
});

const TOP_COUNTRIES = JSON.stringify({
  items: [
    {
      countries: [
        { country: 'US', views: '1000000000-9999999999', rank: 1, views_ceil: 2500000000 },
        { country: 'GB', views: '100000000-999999999', rank: 2, views_ceil: 700000000 },
      ],
    },
  ],
});

const mockFetch: FetchText = async (url) => {
  if (url.includes('/per-article/') && url.includes('/OpenAI/')) return OPENAI_SERIES;
  if (url.includes('/per-article/') && url.includes('/Anthropic/')) return ANTHROPIC_SERIES;
  if (url.includes('/top/')) return TOP_ARTICLES;
  if (url.includes('/aggregate/')) return AGGREGATE_JSON;
  if (url.includes('/top-by-country/')) return TOP_COUNTRIES;
  throw new Error('HTTP 404');
};

describe('wikimedia-pageviews-brand-trends-mcp', () => {
  it('registers all 5 tools and uses polite Wikimedia User-Agent', () => {
    expect(TOOL_INFO).toHaveLength(5);
    expect(USER_AGENT).toBe('mcpstamp-wiki/1.0 (hello@mcpstamp.com)');
  });

  it('computes article pageviews, peak day, and half-over-half trend', async () => {
    const res = await getArticlePageviews(mockFetch, { article: 'OpenAI', start: '2026-11-01', end: '2026-11-02' });
    expect(res.total_views).toBe(25000);
    expect(res.half_over_half_trend_pct).toBe(50);
    expect((res.peak_period as { date: string }).date).toBe('20261102');
  });

  it('rejects inverted date range', async () => {
    await expect(getArticlePageviews(mockFetch, { article: 'OpenAI', start: '20261110', end: '20261101' })).rejects.toThrow(InputError);
  });

  it('filters out Main_Page and Special pages by default in top articles', async () => {
    const res = await getTopViewedArticles(mockFetch, { year: 2026, month: 11, day: 1 });
    const list = res.articles as Array<{ article: string }>;
    expect(list.map((a) => a.article)).toEqual(['OpenAI', 'Nvidia']);
  });

  it('includes system pages when exclude_system is false', async () => {
    const res = await getTopViewedArticles(mockFetch, { year: 2026, month: 11, day: 1, exclude_system: false });
    expect((res.articles as unknown[]).length).toBe(4);
  });

  it('compares brand attention share across articles', async () => {
    const res = await compareBrandAttention(mockFetch, {
      articles: ['OpenAI', 'Anthropic'],
      start: '20261101',
      end: '20261102',
    });
    expect(res.combined_views).toBe(35000);
    const rankings = res.rankings as Array<{ article: string; attention_share_pct: number }>;
    expect(rankings[0].article).toBe('OpenAI');
    expect(rankings[0].attention_share_pct).toBe(71.4);
  });

  it('rejects compare_brand_attention with fewer than 2 articles', async () => {
    await expect(compareBrandAttention(mockFetch, { articles: ['OpenAI'] })).rejects.toThrow(InputError);
  });

  it('fetches project aggregate total views', async () => {
    const res = await getProjectTotalViews(mockFetch, { start: '20261101', end: '20261102' });
    expect(res.total_views).toBe(510000000);
    expect(res.average_views).toBe(255000000);
  });

  it('fetches top countries by views', async () => {
    const res = await getTopCountriesByViews(mockFetch, { year: 2026, month: 10, limit: 10 });
    const countries = res.countries as Array<{ country: string }>;
    expect(countries[0].country).toBe('US');
  });

  it('computes deterministic default date range', () => {
    const range = defaultDateRange(7, new Date('2026-11-10T12:00:00Z'));
    expect(range).toEqual({ start: '20261103', end: '20261109' });
  });

  it('normalizes future MCP protocol version headers cleanly', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    expect(normalizeProtocolVersion(req).headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});
