// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  compareBrandAttention,
  getArticlePageviews,
  getProjectTotalViews,
  getTopCountriesByViews,
  getTopViewedArticles,
  InputError,
  REPO,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'wikimedia-pageviews-brand-trends',
  metaDescription:
    'Live Wikimedia REST Pageviews API for brand attention share, Wikipedia article traffic trends, top pages, and country rankings over MCP.',
  intro:
    'Live Wikimedia Pageviews analytics for brand share-of-attention, Wikipedia article traffic trends, trending topics, and geographic demand.',
};

export const TOOL_INFO = [
  {
    name: 'get_article_pageviews',
    blurb: 'Fetch daily or monthly Wikipedia pageview time series, peak day, and trend momentum for any article.',
  },
  {
    name: 'get_top_viewed_articles',
    blurb: 'Retrieve the top viewed Wikipedia articles for any date with system pages optionally filtered out.',
  },
  {
    name: 'compare_brand_attention',
    blurb: 'Compare 2 to 6 brands, companies, or topics head-to-head by Wikipedia share of attention and momentum.',
  },
  {
    name: 'get_project_total_views',
    blurb: 'Get aggregate Wikimedia project pageview totals across daily or monthly intervals.',
  },
  {
    name: 'get_top_countries_by_views',
    blurb: 'Rank countries by monthly Wikipedia readership volume for geographic demand research.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Wikimedia Pageviews API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'get_article_pageviews',
    {
      title: 'Get Wikipedia article pageviews',
      description: 'Fetch daily or monthly pageviews, average traffic, peak date, and half-over-half trend for a Wikipedia article.',
      inputSchema: {
        article: z.string().min(1).describe('Wikipedia article title (e.g. "OpenAI", "Nvidia", "Stripe,_Inc.").'),
        project: z.string().optional().describe('Wikimedia project (default "en.wikipedia").'),
        start: z.string().optional().describe('Start date in YYYYMMDD or YYYY-MM-DD (defaults to 30 days ago).'),
        end: z.string().optional().describe('End date in YYYYMMDD or YYYY-MM-DD (defaults to yesterday).'),
        granularity: z.enum(['daily', 'monthly']).optional().describe('Aggregation granularity (default "daily").'),
        access: z.enum(['all-access', 'desktop', 'mobile-app', 'mobile-web']).optional().describe('Device access filter (default "all-access").'),
        agent: z.enum(['user', 'all-agents', 'spider', 'automated']).optional().describe('Traffic agent filter (default "user").'),
      },
      annotations: { title: 'Get Wikipedia article pageviews', ...RO },
    },
    wrap((a: any) => getArticlePageviews(fetchText, a))
  );

  server.registerTool(
    'get_top_viewed_articles',
    {
      title: 'Get top viewed Wikipedia articles',
      description: 'Return the highest-traffic Wikipedia articles for a given day, excluding Main_Page and Special pages by default.',
      inputSchema: {
        year: z.number().int().min(2015).max(2100).optional().describe('4-digit year (defaults to 2 days ago).'),
        month: z.number().int().min(1).max(12).optional().describe('Month 1-12.'),
        day: z.number().int().min(1).max(31).optional().describe('Day 1-31.'),
        project: z.string().optional().describe('Wikimedia project (default "en.wikipedia").'),
        access: z.enum(['all-access', 'desktop', 'mobile-app', 'mobile-web']).optional().describe('Access channel (default "all-access").'),
        exclude_system: z.boolean().optional().describe('Exclude Main_Page and Special:/Wikipedia: pages (default true).'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum articles to return (default 25).'),
      },
      annotations: { title: 'Get top viewed Wikipedia articles', ...RO },
    },
    wrap((a: any) => getTopViewedArticles(fetchText, a))
  );

  server.registerTool(
    'compare_brand_attention',
    {
      title: 'Compare Wikipedia brand attention share',
      description: 'Compare 2 to 6 brands, products, or entities by total Wikipedia user pageviews, attention share percentage, and trend.',
      inputSchema: {
        articles: z.array(z.string().min(1)).min(2).max(6).describe('2 to 6 Wikipedia article titles to compare (e.g. ["OpenAI", "Anthropic", "Nvidia"]).'),
        project: z.string().optional().describe('Wikimedia project (default "en.wikipedia").'),
        start: z.string().optional().describe('Start date in YYYYMMDD or YYYY-MM-DD (defaults to 30 days ago).'),
        end: z.string().optional().describe('End date in YYYYMMDD or YYYY-MM-DD (defaults to yesterday).'),
        access: z.enum(['all-access', 'desktop', 'mobile-app', 'mobile-web']).optional().describe('Access channel (default "all-access").'),
      },
      annotations: { title: 'Compare Wikipedia brand attention share', ...RO },
    },
    wrap((a: any) => compareBrandAttention(fetchText, a))
  );

  server.registerTool(
    'get_project_total_views',
    {
      title: 'Get Wikimedia project aggregate views',
      description: 'Retrieve total pageviews across an entire Wikimedia project (such as en.wikipedia) for a date range.',
      inputSchema: {
        project: z.string().optional().describe('Wikimedia project (default "en.wikipedia").'),
        start: z.string().optional().describe('Start date YYYYMMDD or YYYY-MM-DD (defaults to 14 days ago).'),
        end: z.string().optional().describe('End date YYYYMMDD or YYYY-MM-DD (defaults to yesterday).'),
        granularity: z.enum(['daily', 'monthly']).optional().describe('Granularity (default "daily").'),
        access: z.enum(['all-access', 'desktop', 'mobile-app', 'mobile-web']).optional().describe('Access channel (default "all-access").'),
        agent: z.enum(['user', 'all-agents', 'spider', 'automated']).optional().describe('Agent filter (default "user").'),
      },
      annotations: { title: 'Get Wikimedia project aggregate views', ...RO },
    },
    wrap((a: any) => getProjectTotalViews(fetchText, a))
  );

  server.registerTool(
    'get_top_countries_by_views',
    {
      title: 'Get top countries by Wikipedia views',
      description: 'Rank countries by monthly Wikipedia readership volume for a given year and month.',
      inputSchema: {
        year: z.number().int().min(2015).max(2100).optional().describe('4-digit year (defaults to 2 months ago).'),
        month: z.number().int().min(1).max(12).optional().describe('Month 1-12.'),
        project: z.string().optional().describe('Wikimedia project (default "en.wikipedia").'),
        access: z.enum(['all-access', 'desktop', 'mobile-app', 'mobile-web']).optional().describe('Access channel (default "all-access").'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum countries to return (default 25).'),
      },
      annotations: { title: 'Get top countries by Wikipedia views', ...RO },
    },
    wrap((a: any) => getTopCountriesByViews(fetchText, a))
  );

  return server;
}
