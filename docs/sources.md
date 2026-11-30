# Sources · 信源说明

What ClueArk can ingest today, how social crawl is wired, and how to extend it.  
观枢当前支持的信源类型、社交采集如何接入，以及如何自行扩展。

中文版：[`sources_zh.md`](./sources_zh.md)

## Kinds (site-wide)

Aligned with Mongo / API (`SOURCE_KIND`):

| Kind | Role | Worker job |
|------|------|------------|
| `rss` | RSS / Atom feeds | `source_poll` |
| `web` | HTML pages (selectors / sitemap / single page) | `source_poll` |
| `social` | Social accounts (X / Truth Social) | `crawl_social` |

Built-in seeds: `data/built-in-catalog.json` (`BUILTIN_CATALOG_PATH`).

### `web` modes

| Mode | Role |
|------|------|
| `list` | List / notice / article index page + CSS selectors (default) |
| `sitemap` | Sitemap URL |
| `single_page` | Single page |

### `social` platforms

| Platform | Role |
|----------|------|
| `x` | X (Twitter) |
| `truthsocial` | Truth Social |

## Social upstream (Twidata by default)

**Default implementation** talks to [Twidata](https://twidata.wvovw.com) (`backend/src/modules/twidata/`).  
For deployments that need **reliable reachability from mainland China**, Twidata is the recommended default upstream.

| Env | Role |
|-----|------|
| `TWIDATA_BASE_URL` | API base (default `https://twidata.wvovw.com`) |
| `TWIDATA_API_KEY` | Bearer key; without it, social crawl is skipped |

This is a **deployment recommendation**, not a runtime region picker — the code does not auto-select a region.

Without `TWIDATA_API_KEY`, `rss` / `web` still work; `social` sources will not be crawled.

## Replacing or adding a social upstream

Social ingest is **not** a drop-in env swap today. Crawl logic is wired to Twidata request/response shapes (`TwidataClient`, `TwidataXService`, `TwidataTruthService`, `SocialFetchService`).

Pointing `TWIDATA_BASE_URL` at an incompatible API (for example **X Corp**’s official API, or a third-party such as **wexapi.io**) will **not** work unless that API matches Twidata’s contract.

To use another upstream you need to:

1. Implement an adapter with the same responsibilities as `SocialFetchService` (resolve account → fetch timeline / posts → normalize into feed items).
2. Register it on the `crawl_social` job path in the worker.
3. Keep Truth Social / X platform enums in sync with what you actually support.

X Corp official API and wexapi.io are **examples of alternative upstreams** you can integrate yourself — they are **not** built-in provider options.

## Roadmap

We plan to expand sources over time:

- More **kinds** beyond `rss` / `web` / `social`
- More **social platforms** and/or **upstream providers**
- Clearer pluggable adapters so swapping crawl backends is less invasive

What ships today remains the three kinds above. Broader social / hot sources are also tracked on the root README roadmap.

## Related

- Architecture: [`architecture.md`](./architecture.md)
- Env template: [`.env.example`](../.env.example)
- Deploy: [`../deploy/README.md`](../deploy/README.md)
