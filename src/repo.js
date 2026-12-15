// Repo due diligence: what a discussion post cannot tell you.
// Reads the public repo page + README, and scores installation / bundling evidence.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const stripTags = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

async function getText(url, { signal, tries = 3 } = {}) {
  let last
  for (let i = 0; i < tries; i++) {
    if (signal?.aborted) throw signal.reason ?? new Error('aborted')
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,text/plain' }, signal })
      if (res.status === 404) return ''
      const text = await res.text()
      if (res.status === 429 || text.includes('Too many requests')) throw new Error('rate limited')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      await sleep(250)
      return text
    } catch (err) {
      if (signal?.aborted) throw err
      last = err
      await sleep(1500 * (i + 1))
    }
  }
  throw last ?? new Error('request failed')
}

/** API first (exact numbers, licence, archive flag); HTML page as the fallback. */
async function repoMeta(owner, name, signal) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`https://api.github.com/repos/${owner}/${name}`, {
        headers: { 'user-agent': UA, accept: 'application/vnd.github+json' },
        signal,
      })
      if (res.ok) {
        const j = await res.json()
        await sleep(300)
        return {
          stars: j.stargazers_count ?? 0,
          forks: j.forks_count ?? 0,
          lastActivity: j.pushed_at ?? '',
          license: j.license?.spdx_id && j.license.spdx_id !== 'NOASSERTION' ? j.license.spdx_id : '',
          archived: Boolean(j.archived),
          topics: j.topics ?? [],
          description: j.description ?? '',
          openIssues: j.open_issues_count ?? 0,
          createdAt: j.created_at ?? '',
        }
      }
      if (res.status === 403 || res.status === 429) { await sleep(3000); continue }
      break
    } catch {
      if (signal?.aborted) throw signal.reason ?? new Error('aborted')
      await sleep(1500)
    }
  }
  const html = await getText(`https://github.com/${owner}/${name}`, { signal })
  return parseRepoPage(html)
}

function parseRepoPage(html) {
  const starsM = html.match(/id="repo-stars-counter-star"[^>]*title="([\d,]+)"/)
  const forksM = html.match(/id="repo-network-counter"[^>]*title="([\d,]+)"/)
  const times = [...html.matchAll(/<relative-time datetime="([^"]+)"/g)].map((m) => m[1]).sort()
  const licenseM = html.match(/octicon-law[\s\S]{0,400}?>\s*([^<]{2,40}?license)\s*</i)
  const topics = [...html.matchAll(/class="topic-tag topic-tag-link"[^>]*>\s*([^<\s][^<]*?)\s*</g)].map((m) => m[1].trim())
  const descM = html.match(/<meta name="description" content="([^"]*)"/)
  return {
    stars: starsM ? Number(starsM[1].replace(/,/g, '')) : 0,
    forks: forksM ? Number(forksM[1].replace(/,/g, '')) : 0,
    lastActivity: times.length ? times[times.length - 1] : '',
    firstActivity: times.length ? times[0] : '',
    license: licenseM ? licenseM[1].trim() : '',
    archived: /This repository has been archived/i.test(html),
    topics,
    description: descM ? stripTags(descM[1]) : '',
  }
}

const daysSince = (iso) => (iso ? Math.round((Date.now() - Date.parse(iso)) / 86400000) : null)

function scoreRepo(r) {
  const parts = {}
  parts.stars = +Math.min(1, Math.log1p(r.stars) / Math.log1p(500)) .toFixed(3) * 20
  const d = r.ageDays
  parts.recency = d === null ? 0 : d <= 14 ? 20 : d <= 45 ? 14 : d <= 120 ? 8 : d <= 365 ? 3 : 0
  parts.install = r.readme.hasInstallCommand ? 15 : 0
  parts.bundle = r.readme.hasBundle ? 10 : 0
  parts.versionRange = r.readme.hasVersionRange ? 10 : 0
  parts.docs = Math.min(15, (r.readme.length >= 4000 ? 10 : r.readme.length >= 1500 ? 7 : r.readme.length > 300 ? 3 : 0) + (r.readme.images >= 1 ? 5 : 0))
  parts.license = r.license ? 10 : 0
  const penalties = (r.archived ? 20 : 0) + (r.readme.hasInstallCommand ? 0 : 10) + (r.license ? 0 : 5)
  const total = Math.max(0, Math.min(100, Object.values(parts).reduce((a, b) => a + b, 0) - penalties))
  return { total: +total.toFixed(1), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, +v.toFixed(1)])), penalties }
}

function readmeSignals(text) {
  return {
    length: text.length,
    images: (text.match(/!\[[^\]]*\]\([^)]+\)|<img\s/gi) || []).length,
    hasInstallCommand: /dsh\s+plugin\s+(--profile\s+\S+\s+)?add/i.test(text),
    hasBundle: /dsh\.bundle|cordis\.patch\.yml|dsh:\s*\n\s*bundle/i.test(text),
    hasVersionRange: /engines[\s\S]{0,80}dsh|"dsh"\s*:\s*"[><=^~]/i.test(text),
    mentionsTests: /vitest|jest|测试|tests?/i.test(text),
    bilingual: /[\u4e00-\u9fff]/.test(text) && /[a-zA-Z]{20,}/.test(text),
  }
}

/** Check one repo: owner/name or full URL. */
export async function checkRepo(ref, { signal } = {}) {
  const clean = ref.replace(/^https?:\/\/github\.com\//, '').replace(/\/+$/, '').replace(/\.git$/, '')
  const [owner, name] = clean.split('/')
  if (!owner || !name) throw new Error(`not a repo reference: ${ref}`)
  const page = await repoMeta(owner, name, signal)
  let readme = ''
  for (const file of ['README.md', 'readme.md', 'README.zh.md', 'README.MD']) {
    readme = await getText(`https://raw.githubusercontent.com/${owner}/${name}/HEAD/${file}`, { signal })
    if (readme) break
  }
  const signals = readmeSignals(readme)
  // package.json is the authoritative place for `dsh.bundle` and `engines.dsh`; the README is only a hint.
  let pkg = null
  try {
    const raw = await getText(`https://raw.githubusercontent.com/${owner}/${name}/HEAD/package.json`, { signal })
    if (raw) pkg = JSON.parse(raw)
  } catch { pkg = null }
  if (pkg) {
    signals.hasBundle = Boolean(pkg.dsh?.bundle || pkg.dsh?.profile) || signals.hasBundle
    signals.hasVersionRange = Boolean(pkg.engines?.dsh) ||
      Object.keys({ ...(pkg.peerDependencies ?? {}), ...(pkg.dependencies ?? {}) }).some((k) => k.startsWith('@deepseek-ai/dsh')) ||
      signals.hasVersionRange
    signals.hasInstallCommand = signals.hasInstallCommand || /dsh plugin/i.test(pkg.description ?? '')
  }
  const rec = {
    repo: `${owner}/${name}`,
    url: `https://github.com/${owner}/${name}`,
    ...page,
    ageDays: daysSince(page.lastActivity),
    readme: signals,
    packageJson: pkg ? { name: pkg.name, version: pkg.version, engines: pkg.engines?.dsh ?? null, bundle: Boolean(pkg.dsh?.bundle) } : null,
  }
  rec.score = scoreRepo(rec)
  rec.integrationDepth = signals.hasBundle && signals.hasInstallCommand ? 'bundle+install' : signals.hasBundle ? 'bundle' : signals.hasInstallCommand ? 'install-only' : 'unclear'
  return rec
}

export async function checkRepos(refs, { signal, limit = 40, onProgress } = {}) {
  const out = []
  for (const [i, ref] of refs.slice(0, limit).entries()) {
    try {
      const r = await checkRepo(ref, { signal })
      out.push(r)
      onProgress?.(i + 1, refs.length, r)
    } catch (err) {
      out.push({ repo: ref, error: String(err?.message ?? err) })
      onProgress?.(i + 1, refs.length, null)
    }
  }
  return out.sort((a, b) => (b.score?.total ?? -1) - (a.score?.total ?? -1))
}
