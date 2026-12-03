# wikimedia-pageviews-brand-trends-mcp

Live Wikimedia REST Pageviews analytics for Wikipedia article traffic, daily trending topics, head-to-head brand attention share, project totals, and monthly country readership over Model Context Protocol (MCP). Market researchers, PR teams, equity analysts, and brand strategists can track real-time public interest with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://wikimedia-pageviews-brand-trends-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `get_article_pageviews` | Pull daily or monthly Wikipedia traffic, peak date, and half-over-half trend for any article |
| `get_top_viewed_articles` | List the highest-traffic Wikipedia pages for a date with system pages optionally excluded |
| `compare_brand_attention` | Benchmark 2 to 6 brands, companies, or topics by Wikipedia share of attention and momentum |
| `get_project_total_views` | Query aggregate Wikimedia project traffic totals over daily or monthly windows |
| `get_top_countries_by_views` | Rank countries by monthly Wikipedia readership volume for geographic demand analysis |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "wikimedia-pageviews-brand-trends": {
      "url": "https://wikimedia-pageviews-brand-trends-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `wikimedia.org/api/rest_v1/metrics/pageviews/` with Wikimedia's required polite `User-Agent` header (`mcpstamp-wiki/1.0 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.wikimedia-pageviews-brand-trends-mcp) with hosted commercial servers and priority endpoints.
