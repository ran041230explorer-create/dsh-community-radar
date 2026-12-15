// Metrics layer: turns the collected records into the numbers a brief can quote.
// Every function here is pure; files are written by report.js.

const hasCJK = (s) => /[\u4e00-\u9fff]/.test(s)

export const weekKey = (iso) => {
  const d = new Date(iso)
  const day = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - day)
  return d.toISOString().slice(0, 10)
}
export const monthKey = (iso) => iso.slice(0, 7)

export const median = (a) => {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export const gini = (a) => {
  const s = [...a].sort((x, y) => x - y)
  const n = s.length
  const total = s.reduce((x, y) => x + y, 0)
  if (!n || total === 0) return 0
  const cum = s.reduce((acc, v, i) => acc + (i + 1) * v, 0)
  return (2 * cum) / (n * total) - (n + 1) / n
}

export const BUCKETS = [
  ['模型接入/路由/额度', /quota|router|budget|model[- ]?ops|provider|vertex|adapter|token|cost|balance|usage|rate.?limit|模型|额度|预算|路由|计费|余额|用量|接入/i],
  ['会话管理/人格/记忆', /session|persona|memory|context|resume|restore|会话|人格|记忆|上下文|知识库|rag/i],
  ['界面/主题/渲染', /theme|ui|appearance|skin|pet|wallpaper|scroll|canvas|layout|mermaid|highlight|鲸鱼|主题|外观|皮肤|桌宠|壁纸|滚动|画布|界面|渲染|高亮/i],
  ['工作流/自动化/技能', /workflow|skill|automat|cron|schedule|loop|plan|batch|taskflow|工作流|技能|自动化|定时|计划|批处理|任务/i],
  ['远程/移动/桌面端', /remote|mobile|phone|desktop|tunnel|share|carry|tui|wsl|手机|远程|桌面/i],
  ['浏览器/电脑操作', /browser|chrome|computer[- ]?use|cua|浏览器|playwright/i],
  ['搜索/联网/抓取', /search|web ?fetch|crawl|scrap|搜索|联网|抓取|firecrawl|serper/i],
  ['安全/权限/审计', /guard|safety|permission|audit|sandbox|approval|安全|权限|审计|沙箱|审批/i],
  ['多智能体/团队/委派', /agent[- ]?team|multi[- ]?agent|squad|swarm|dispatch|subagent|legion|团队|多代理|委派|子代理|acp/i],
  ['媒体/图像/语音/视频', /image|video|audio|voice|media|ocr|vision|tts|stt|语音|图像|视频|媒体/i],
  ['开发/工作区/文件/Git', /workbench|git|gitlab|file|terminal|shell|workspace|diff|review|editor|代码|文件|终端|工作区|仓库/i],
  ['提示/输入增强', /hint|prompt|suggest|input|composer|midtalk|插话|提示|输入|补全/i],
  ['数据/看板/可视化', /dashboard|chart|analytic|report|visual|看板|数据|图表|可视化|报表/i],
  ['连接器/集成/外部服务', /mcp|connector|integration|slack|notion|discord|telegram|webhook|feishu|飞书|oss|home assistant|mail|邮件|连接器|集成/i],
  ['备份/诊断/稳定性', /backup|health|doctor|self[- ]?heal|crash|monitor|guardrail|备份|诊断|修复|监控|稳定|崩溃/i],
  ['文档/教程/手册', /handbook|guide|docs|tutorial|手册|教程|文档|awesome/i],
]

export const bucketsOf = (title) => {
  const hit = BUCKETS.filter(([, re]) => re.test(title)).map(([n]) => n)
  return hit.length ? hit : ['其他/未归类']
}

/** Adoption score from community signals only (0-50). Attention is heavily skewed, so use logs. */
export function adoptionScore(upvotes, comments) {
  const up = Math.min(1, Math.log1p(upvotes) / Math.log1p(8)) * 30
  const cm = Math.min(1, Math.log1p(comments) / Math.log1p(15)) * 20
  return +(up + cm).toFixed(1)
}

/** Title-level hygiene: does the post follow the category's own template? */
export function hygiene(title) {
  const flags = []
  if (!/^\s*(DSH|dsh)\s*[|｜:—-]/i.test(title)) flags.push('标题未用 DSH｜项目｜一句话 格式')
  if (title.length > 90) flags.push('标题过长（>90 字符），列表页会被截断')
  if (!/[|｜]/.test(title)) flags.push('缺少分隔符，看不出项目名')
  return flags
}

const norm = (t) => t.toLowerCase()
  .replace(/[（(].*?[)）]/g, ' ')
  .replace(/dsh|deepseek harness/g, ' ')
  .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
  .trim()

const tokens = (t) => new Set(norm(t).split(' ').filter((x) => x.length > 1))

function jaccard(a, b) {
  const inter = [...a].filter((x) => b.has(x)).length
  return inter / (a.size + b.size - inter)
}

/** Cluster posts whose titles describe the same problem (near-duplicates / competing takes). */
export function duplicationClusters(rows, threshold = 0.5) {
  const toks = rows.map((r) => tokens(r.title))
  const parent = rows.map((_, i) => i)
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      if (jaccard(toks[i], toks[j]) >= threshold) parent[find(i)] = find(j)
    }
  }
  const groups = new Map()
  rows.forEach((r, i) => {
    const root = find(i)
    if (!groups.has(root)) groups.set(root, [])
    groups.get(root).push(r)
  })
  return [...groups.values()]
    .filter((g) => g.length >= 2)
    .map((g) => ({
      size: g.length,
      authors: [...new Set(g.map((x) => x.author))].length,
      posts: g.map((x) => ({ id: x.id, author: x.author, upvotes: x.upvotes, comments: x.comments, date: x.createdAt.slice(0, 10), title: x.title })),
    }))
    .sort((a, b) => b.size - a.size)
}

export function summarize(rows, repos = []) {
  const posts = rows.filter((r) => r.title && r.id)
  const byWeek = new Map()
  const byMonth = new Map()
  const firstSeen = new Map()
  const perAuthor = new Map()
  const byBucket = new Map()

  for (const r of posts) {
    if (!firstSeen.has(r.author) || r.createdAt < firstSeen.get(r.author)) firstSeen.set(r.author, r.createdAt)
    for (const [map, key] of [[byWeek, weekKey(r.createdAt)], [byMonth, monthKey(r.createdAt)]]) {
      if (!map.has(key)) map.set(key, { posts: 0, authors: new Set(), upvotes: 0, comments: 0, zeroComment: 0 })
      const b = map.get(key)
      b.posts++
      b.authors.add(r.author)
      b.upvotes += r.upvotes
      b.comments += r.comments
      if (r.comments === 0) b.zeroComment++
    }
    if (!perAuthor.has(r.author)) perAuthor.set(r.author, { posts: 0, upvotes: 0, comments: 0, ids: [] })
    const a = perAuthor.get(r.author)
    a.posts++
    a.upvotes += r.upvotes
    a.comments += r.comments
    a.ids.push(r.id)
    for (const b of bucketsOf(r.title)) {
      if (!byBucket.has(b)) byBucket.set(b, { posts: 0, authors: new Set(), upvotes: 0, comments: 0, zeroComment: 0 })
      const s = byBucket.get(b)
      s.posts++
      s.authors.add(r.author)
      s.upvotes += r.upvotes
      s.comments += r.comments
      if (r.comments === 0) s.zeroComment++
    }
  }

  const newAuthorsByWeek = new Map()
  for (const iso of firstSeen.values()) {
    const w = weekKey(iso)
    newAuthorsByWeek.set(w, (newAuthorsByWeek.get(w) ?? 0) + 1)
  }

  const weekly = [...byWeek.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([week, v]) => ({
    week, posts: v.posts, authors: v.authors.size, newAuthors: newAuthorsByWeek.get(week) ?? 0, upvotes: v.upvotes, comments: v.comments,
  }))
  const monthly = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([month, v]) => ({
    month, posts: v.posts, authors: v.authors.size, upvotes: v.upvotes, comments: v.comments,
    zeroCommentShare: +(v.zeroComment / v.posts).toFixed(3),
  }))

  const up = posts.map((r) => r.upvotes)
  const cm = posts.map((r) => r.comments)
  const authors = [...perAuthor.entries()].sort((a, b) => b[1].posts - a[1].posts)

  const buckets = [...byBucket.entries()].map(([name, v]) => ({
    name,
    posts: v.posts,
    authors: v.authors.size,
    avgUpvotes: +(v.upvotes / v.posts).toFixed(2),
    avgComments: +(v.comments / v.posts).toFixed(2),
    zeroCommentShare: +(v.zeroComment / v.posts).toFixed(3),
  })).sort((a, b) => b.posts - a.posts)

  return {
    window: { first: posts[0]?.createdAt ?? null, last: posts[posts.length - 1]?.createdAt ?? null, days: posts.length ? Math.round((Date.parse(posts[posts.length - 1].createdAt) - Date.parse(posts[0].createdAt)) / 86400000) : 0 },
    totals: {
      posts: posts.length,
      authors: perAuthor.size,
      upvotes: up.reduce((a, b) => a + b, 0),
      comments: cm.reduce((a, b) => a + b, 0),
      postsPerDay: +(posts.length / Math.max(1, (Date.parse(posts[posts.length - 1].createdAt) - Date.parse(posts[0].createdAt)) / 86400000)).toFixed(2),
    },
    attention: {
      zeroComment: cm.filter((v) => v === 0).length,
      zeroCommentShare: +(cm.filter((v) => v === 0).length / posts.length).toFixed(3),
      zeroUpvote: up.filter((v) => v === 0).length,
      medianUpvotes: median(up),
      medianComments: median(cm),
      maxUpvotes: Math.max(0, ...up),
      maxComments: Math.max(0, ...cm),
      giniUpvotes: +gini(up).toFixed(3),
      giniComments: +gini(cm).toFixed(3),
      upvotesAtLeast3: up.filter((v) => v >= 3).length,
      commentsAtLeast3: cm.filter((v) => v >= 3).length,
    },
    authors: {
      total: perAuthor.size,
      onePost: authors.filter(([, v]) => v.posts === 1).length,
      onePostShare: +(authors.filter(([, v]) => v.posts === 1).length / perAuthor.size).toFixed(3),
      with3Plus: authors.filter(([, v]) => v.posts >= 3).length,
      top10ShareOfPosts: +(authors.slice(0, 10).reduce((a, [, v]) => a + v.posts, 0) / posts.length).toFixed(3),
      top: authors.slice(0, 20).map(([name, v]) => ({ name, posts: v.posts, upvotes: v.upvotes, comments: v.comments, ids: v.ids.slice(0, 8) })),
    },
    format: {
      followsDSHTitle: posts.filter((r) => /^\s*(DSH|dsh)\s*[|｜:—-]/i.test(r.title)).length,
      chineseTitle: posts.filter((r) => hasCJK(r.title)).length,
      englishOnly: posts.filter((r) => !hasCJK(r.title)).length,
      avgTitleLen: +(posts.reduce((a, r) => a + r.title.length, 0) / posts.length).toFixed(1),
    },
    weekly,
    monthly,
    buckets,
    duplicates: duplicationClusters(posts),
    repos: repos.length ? {
      count: repos.length,
      medianStars: median(repos.map((r) => r.stars)),
      zeroStar: repos.filter((r) => r.stars === 0).length,
      languages: repos.reduce((m, r) => ((m[r.language || 'none'] = (m[r.language || 'none'] ?? 0) + 1), m), {}),
    } : null,
  }
}

/** Rank posts for a shortlist. Community signals only; repo-level evidence is added by repoCheck. */
export function shortlist(rows, { minUpvotes = 0, minComments = 0, limit = 30 } = {}) {
  return rows
    .filter((r) => r.upvotes >= minUpvotes && r.comments >= minComments)
    .map((r) => ({
      ...r,
      buckets: bucketsOf(r.title),
      adoption: adoptionScore(r.upvotes, r.comments),
      flags: hygiene(r.title),
    }))
    .sort((a, b) => b.adoption - a.adoption || b.upvotes - a.upvotes || b.comments - a.comments)
    .slice(0, limit)
}
