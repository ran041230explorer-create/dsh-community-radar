// Rendering layer: CSV ledgers and a markdown brief whose every number traces to stats.json.

const esc = (v) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows, columns) {
  const head = columns.join(',')
  const body = rows.map((r) => columns.map((c) => esc(r[c])).join(','))
  return [head, ...body].join('\n')
}

export const LEDGER_COLUMNS = ['id', 'date', 'author', 'upvotes', 'comments', 'buckets', 'adoption', 'flags', 'title', 'url']

export function ledgerRows(rows) {
  return rows.map((r) => ({
    id: r.id,
    date: (r.createdAt ?? '').slice(0, 10),
    author: r.author,
    upvotes: r.upvotes,
    comments: r.comments,
    buckets: (r.buckets ?? []).join(' / '),
    adoption: r.adoption ?? '',
    flags: (r.flags ?? []).join(' / '),
    title: r.title,
    url: r.url,
  }))
}

const pct = (x) => `${(x * 100).toFixed(1)}%`
// Titles often contain "|" (the recommended format is DSH | name | one-liner), which would
// break a markdown table; swap it for the full-width bar before rendering a cell.
const cell = (s) => String(s ?? '').replace(/\|/g, '｜')

export function renderBrief({ summary: s, shortlist = [], repoChecks = [], generatedAt = new Date().toISOString(), source = '' }) {
  const lines = []
  lines.push('# DSH 插件社区雷达简报')
  lines.push('')
  lines.push(`> 数据来源：${source || 'GitHub Discussions › Show Your Plugins!（is:open, sort:date_created）'}。`)
  lines.push(`> 抓取时间：${generatedAt}；窗口：${(s.window.first ?? '').slice(0, 10)} → ${(s.window.last ?? '').slice(0, 10)}（${s.window.days} 天）。`)
  lines.push('')
  lines.push('## 一、一句话结论')
  lines.push('')
  lines.push(
    `【数据】${s.totals.posts} 个插件帖、${s.totals.authors} 位作者、${s.totals.comments} 条评论，平均每天 ${s.totals.postsPerDay} 个新帖；` +
      `${pct(s.attention.zeroCommentShare)} 的帖子没有任何回复，评论基尼系数 ${s.attention.giniComments}。` +
      `供给很旺，注意力极薄——这是“分发问题”，不是“供给问题”。`,
  )
  lines.push('')
  lines.push('## 二、供给与节奏')
  lines.push('')
  lines.push('| 月份 | 帖子 | 作者 | 评论 | 零回复占比 |')
  lines.push('| --- | --- | --- | --- | --- |')
  for (const m of s.monthly) lines.push(`| ${m.month} | ${m.posts} | ${m.authors} | ${m.comments} | ${pct(m.zeroCommentShare)} |`)
  lines.push('')
  const peak = [...s.weekly].sort((a, b) => b.posts - a.posts)[0]
  if (peak) lines.push(`【数据】单周峰值出现在 ${peak.week} 这一周：${peak.posts} 个帖子、${peak.authors} 位作者，其中 ${peak.newAuthors} 位是首次发帖。`)
  lines.push('')
  lines.push('## 三、注意力分布')
  lines.push('')
  lines.push(`- 中位帖子：${s.attention.medianUpvotes} 个 Upvote、${s.attention.medianComments} 条评论；最高的一个拿到 ${s.attention.maxUpvotes} 个 Upvote、${s.attention.maxComments} 条评论。`)
  lines.push(`- ${s.attention.zeroComment} 个帖子（${pct(s.attention.zeroCommentShare)}）零回复；只有 ${s.attention.commentsAtLeast3} 个帖子有 3 条以上评论。`)
  lines.push(`- Upvote 基尼系数 ${s.attention.giniUpvotes}，评论基尼系数 ${s.attention.giniComments}：少数帖子吃掉了大部分注意力。`)
  lines.push(`- 作者结构：${s.authors.total} 位作者中 ${s.authors.onePost} 位只发过一帖（${pct(s.authors.onePostShare)}）；前 10 位作者贡献了 ${pct(s.authors.top10ShareOfPosts)} 的帖子。`)
  lines.push('')
  lines.push('## 四、选题结构')
  lines.push('')
  lines.push('| 选题（标题关键词归类，可多标签） | 帖子 | 作者 | 平均 Upvote | 平均评论 | 零回复占比 |')
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const b of s.buckets) lines.push(`| ${b.name} | ${b.posts} | ${b.authors} | ${b.avgUpvotes} | ${b.avgComments} | ${pct(b.zeroCommentShare)} |`)
  lines.push('')
  lines.push('## 五、重复与竞争簇')
  lines.push('')
  lines.push(`【数据】标题相似度聚类（Jaccard ≥ 0.5）识别出 ${s.duplicates.length} 个簇，共 ${s.duplicates.reduce((a, c) => a + c.size, 0)} 个帖子在描述同一件事。`)
  lines.push('')
  for (const c of s.duplicates.slice(0, 8)) {
    lines.push(`- **${c.size} 帖 / ${c.authors} 位作者**：${c.posts.map((p) => `#${p.id} ${p.title.slice(0, 60)}`).join('；')}`)
  }
  lines.push('')
  lines.push('## 六、候选清单（社区信号排序，未做仓库核验时仅作初筛）')
  lines.push('')
  lines.push('| # | 帖子 | 作者 | Upvote | 评论 | 选题 | 规范提示 |')
  lines.push('| --- | --- | --- | --- | --- | --- | --- |')
  shortlist.slice(0, 25).forEach((r, i) => {
    lines.push(`| ${i + 1} | [#${r.id}](${r.url}) ${cell(r.title.slice(0, 60))} | ${r.author} | ${r.upvotes} | ${r.comments} | ${(r.buckets ?? []).join(' / ')} | ${(r.flags ?? []).join('；') || '—'} |`)
  })
  lines.push('')
  if (repoChecks.length) {
    lines.push('## 七、仓库核验（安装方式、打包声明、维护节奏）')
    lines.push('')
    lines.push('| 仓库 | Stars | 最近提交 | License | 集成深度 | 得分 |')
    lines.push('| --- | --- | --- | --- | --- | --- |')
    for (const r of repoChecks.slice(0, 25)) {
      if (r.error) { lines.push(`| ${r.repo} | — | — | — | 抓取失败 | ${r.error} |`); continue }
      lines.push(`| [${r.repo}](${r.url}) | ${r.stars} | ${r.ageDays} 天前 | ${r.license || '未声明'} | ${r.integrationDepth} | ${r.score.total} |`)
    }
    lines.push('')
  }
  lines.push('## 八、方法与局限')
  lines.push('')
  lines.push('- 只有列表页可见的信号：Upvote、评论数、作者、创建时间。评论正文、维护者是否回复、帖子是否被官方转发，都需要逐帖抓取才能得到。')
  lines.push('- 选题归类基于标题关键词，会漏掉标题里没写清楚的插件；把它当线索，不要当结论。')
  lines.push('- 相似度聚类会把“同一项目的多次更新贴”和“不同作者的同类插件”混在一起，人工复核时必须分开处理。')
  lines.push('- 得分是启发式权重，用于排序与解释，不代表官方评价；对外引用时应说明权重。')
  lines.push('')
  return lines.join('\n')
}
