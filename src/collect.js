// Collection layer: GitHub Discussions category pages + topic pages -> normalised records.
// No credentials: both sources are public HTML. A GITHUB_TOKEN, when present in the
// environment, is forwarded as a bearer token to raise the rate limit.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function headers() {
  const h = { 'user-agent': UA, accept: 'text/html' }
  if (process.env.GITHUB_TOKEN) h.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  return h
}

async function get(url, { tries = 4, signal, minDelayMs = 350 } = {}) {
  let lastErr
  for (let i = 0; i < tries; i++) {
    if (signal?.aborted) throw signal.reason ?? new Error('aborted')
    try {
      const res = await fetch(url, { headers: headers(), signal })
      const text = await res.text()
      if (res.status === 429 || text.includes('Too many requests')) {
        throw new Error('rate limited')
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      await sleep(minDelayMs)
      return text
    } catch (err) {
      if (signal?.aborted) throw err
      lastErr = err
      await sleep(2000 * (i + 1))
    }
  }
  throw lastErr ?? new Error('request failed')
}

const decode = (s) => s
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')

const stripTags = (s) => decode(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()

export function parseDiscussionPage(html, page) {
  const rows = html.split('<li\n  class="Box-row').slice(1)
  const out = []
  for (const row of rows) {
    const idM = row.match(/href="\/deepseek-ai\/deepseek-harness\/discussions\/(\d+)"/)
    if (!idM) continue
    const titleM = row.match(/class="markdown-title[^"]*"[^>]*>([\s\S]*?)<\/a>/)
    const authorM = row.match(/data-hovercard-url="\/users\/([^/]+)\/hovercard"/)
    const timeM = row.match(/<relative-time datetime="([^"]+)"/)
    const upM = row.match(/aria-label="Upvote: (\d+)"/)
    const cmM = row.match(/aria-label="(\d+) comments?:/)
    out.push({
      id: Number(idM[1]),
      url: `https://github.com/deepseek-ai/deepseek-harness/discussions/${idM[1]}`,
      title: stripTags(titleM ? titleM[1] : ''),
      author: authorM ? authorM[1] : '',
      createdAt: timeM ? timeM[1] : '',
      upvotes: upM ? Number(upM[1]) : 0,
      comments: cmM ? Number(cmM[1]) : 0,
      page,
    })
  }
  return out
}

export function parseTopicPage(html, page) {
  const parts = html.split('<article').slice(1)
  const out = []
  for (const p of parts) {
    const m = p.match(/<h3[^>]*>[\s\S]*?href="\/([^"/]+)\/([^"]+)"/)
    if (!m) continue
    const starsM = p.match(/id="repo-stars-counter-star"[^>]*title="([\d,]+)"/) || p.match(/aria-label="([\d,]+) users starred/)
    const langM = p.match(/itemprop="programmingLanguage">([^<]+)</)
    const descM = p.match(/<p class="color-fg-muted[^"]*"[^>]*>([\s\S]*?)<\/p>/)
    const updatedM = p.match(/<relative-time datetime="([^"]+)"/)
    out.push({
      owner: m[1],
      name: m[2],
      url: `https://github.com/${m[1]}/${m[2]}`,
      stars: starsM ? Number(starsM[1].replace(/,/g, '')) : 0,
      language: langM ? langM[1].trim() : '',
      description: descM ? stripTags(descM[1]) : '',
      updated: updatedM ? updatedM[1] : '',
      page,
    })
  }
  return out
}

export const CATEGORY_URL = (page, category = 'show-your-plugins') =>
  `https://github.com/deepseek-ai/deepseek-harness/discussions/categories/${category}` +
  `?discussions_q=is%3Aopen+sort%3Adate_created+category%3A%22${encodeURIComponent(
    category === 'show-your-plugins' ? 'Show Your Plugins!' : category,
  )}%22&page=${page}`

/**
 * Collect every open discussion in the category, newest first.
 * Stops early when a page yields no rows.
 */
export async function collectDiscussions({ maxPages = 40, category = 'show-your-plugins', signal, onPage } = {}) {
  const seen = new Map()
  let lastPageRows = 0
  for (let page = 1; page <= maxPages; page++) {
    const html = await get(CATEGORY_URL(page, category), { signal })
    const rows = parseDiscussionPage(html, page)
    for (const r of rows) if (!seen.has(r.id)) seen.set(r.id, r)
    onPage?.(page, rows.length, seen.size)
    if (rows.length === 0) break
    lastPageRows = rows.length
    if (page === maxPages && lastPageRows > 0) {
      onPage?.(page, lastPageRows, seen.size, 'page cap reached — raise maxPages for a full census')
    }
  }
  return [...seen.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function collectTopicRepos({ maxPages = 12, signal, onPage } = {}) {
  const seen = new Map()
  for (let page = 1; page <= maxPages; page++) {
    // The search API is the reliable source: the topic HTML page rate-limits hard
    // and does not expose the full list.
    const url = `https://api.github.com/search/repositories?q=topic:dsh-plugin&sort=stars&order=desc&per_page=100&page=${page}`
    const body = await getJson(url, { signal })
    const items = body.items ?? []
    for (const i of items) {
      const rec = {
        owner: i.owner?.login ?? '',
        name: i.name,
        url: i.html_url,
        stars: i.stargazers_count ?? 0,
        language: i.language ?? '',
        description: i.description ?? '',
        updated: i.pushed_at ?? '',
        archived: Boolean(i.archived),
        topics: i.topics ?? [],
        page,
      }
      if (!seen.has(rec.url)) seen.set(rec.url, rec)
    }
    onPage?.(page, items.length, seen.size)
    if (items.length < 100) break
  }
  return [...seen.values()].sort((a, b) => b.stars - a.stars)
}

async function getJson(url, { tries = 4, signal } = {}) {
  let last
  for (let i = 0; i < tries; i++) {
    if (signal?.aborted) throw signal.reason ?? new Error('aborted')
    const res = await fetch(url, {
      headers: { ...headers(), accept: 'application/vnd.github+json' },
      signal,
    })
    if (res.ok) {
      await sleep(2200) // search API: 10 requests/minute unauthenticated
      return res.json()
    }
    last = new Error(`HTTP ${res.status}`)
    await sleep(6000 * (i + 1))
  }
  throw last ?? new Error('request failed')
}
