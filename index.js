// dsh-community-radar — community intelligence tools for the DSH plugin ecosystem.
//
// Three tools, one job: turn the "Show Your Plugins!" category and the dsh-plugin
// topic into a ledger you can rank, quote and act on.
//
//   radar_collect     collect the category (and optionally the topic) into a dataset
//   radar_analyze     compute supply / attention / topic / duplication metrics, write a brief
//   radar_repo_check  verify candidate repos: install path, bundle declaration, maintenance
//   radar_post        turn one verified repo into a post draft or a weekly-digest entry

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import Schema from '@deepseek-ai/schemastery'

import { collectDiscussions, collectTopicRepos } from './src/collect.js'
import { shortlist, summarize } from './src/metrics.js'
import { checkRepo, checkRepos } from './src/repo.js'
import { gate, renderDigestEntry, renderPostDraft } from './src/post.js'
import { LEDGER_COLUMNS, ledgerRows, renderBrief, toCsv } from './src/report.js'

export const name = 'dsh-community-radar'
export const inject = ['tools']

export const Config = Schema.object({
  /** Directory for datasets and reports. Relative paths resolve against the host working directory. */
  outDir: Schema.string().default('.dsh-radar'),
  /** Discussion category slug on deepseek-ai/deepseek-harness. */
  category: Schema.string().default('show-your-plugins'),
  /** How many list pages to walk before stopping (26 posts per page). */
  maxPages: Schema.number().default(40),
  /** Collect the dsh-plugin topic page alongside the discussions. */
  includeTopic: Schema.boolean().default(true),
  /** Shortlist size returned by radar_analyze. */
  shortlistSize: Schema.number().default(30),
})

const abs = (dir) => resolve(process.cwd(), dir)

function ensureDir(file) {
  mkdirSync(dirname(file), { recursive: true })
}

const textOut = (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }]

const OUTPUT_OBJECT = {
  schema: { type: 'object', additionalProperties: true },
  render: textOut,
}

export function apply(ctx, config = {}) {
  const cfg = {
    outDir: config.outDir ?? '.dsh-radar',
    category: config.category ?? 'show-your-plugins',
    maxPages: config.maxPages ?? 40,
    includeTopic: config.includeTopic ?? true,
    shortlistSize: config.shortlistSize ?? 30,
  }

  ctx.tools.register(defineTool({
    name: 'radar_collect',
    description:
      'Collect every open post in the DSH "Show Your Plugins!" GitHub Discussions category (and optionally the dsh-plugin topic) ' +
      'into a local dataset (JSON + CSV). Run this first, then radar_analyze. Public pages only; no credentials required.',
    parameters: {
      outDir: { type: 'string', description: 'Output directory. Defaults to the plugin config (".dsh-radar").' },
      maxPages: { type: 'number', description: 'List pages to walk, 26 posts each. Default 40 (~1,000 posts).' },
      includeTopic: { type: 'boolean', description: 'Also collect github.com/topics/dsh-plugin repos.' },
      maxTopicPages: { type: 'number', description: 'Topic pages to walk, default 6.' },
    },
    output: OUTPUT_OBJECT,
    timeoutMs: 600000,
    async execute(args, exec) {
      const outDir = abs(args.outDir ?? cfg.outDir)
      const posts = await collectDiscussions({
        maxPages: args.maxPages ?? cfg.maxPages,
        category: cfg.category,
        signal: exec.signal,
      })
      const repos = args.includeTopic === false || !cfg.includeTopic
        ? []
        : await collectTopicRepos({ maxPages: args.maxTopicPages ?? 6, signal: exec.signal })

      const datasetPath = resolve(outDir, 'discussions.json')
      const csvPath = resolve(outDir, 'discussions.csv')
      ensureDir(datasetPath)
      writeFileSync(datasetPath, JSON.stringify(posts, null, 2), 'utf8')
      writeFileSync(csvPath, toCsv(posts, ['id', 'createdAt', 'author', 'upvotes', 'comments', 'title', 'url']), 'utf8')

      let topicPath
      if (repos.length) {
        topicPath = resolve(outDir, 'topic_repos.json')
        writeFileSync(topicPath, JSON.stringify(repos, null, 2), 'utf8')
      }

      return {
        datasetPath,
        csvPath,
        topicPath: topicPath ?? null,
        posts: posts.length,
        authors: new Set(posts.map((p) => p.author)).size,
        window: { first: posts[0]?.createdAt ?? null, last: posts.at(-1)?.createdAt ?? null },
        topicRepos: repos.length,
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'radar_analyze',
    description:
      'Analyze a dataset produced by radar_collect: supply rhythm, attention concentration, topic mix, duplicate/competing clusters, ' +
      'and a ranked shortlist. Writes stats.json, ledger.csv, shortlist.csv and brief.md, and returns the key numbers.',
    parameters: {
      datasetPath: { type: 'string', description: 'Path to discussions.json. Defaults to <outDir>/discussions.json.' },
      topicPath: { type: 'string', description: 'Optional path to topic_repos.json.' },
      outDir: { type: 'string', description: 'Where to write the analysis outputs.' },
      shortlistSize: { type: 'number', description: 'Rows in the shortlist, default 30.' },
    },
    output: OUTPUT_OBJECT,
    timeoutMs: 120000,
    async execute(args, exec) {
      const outDir = abs(args.outDir ?? cfg.outDir)
      const datasetPath = args.datasetPath ? resolve(args.datasetPath) : resolve(outDir, 'discussions.json')
      const rows = JSON.parse(readFileSync(datasetPath, 'utf8'))
      const topicPath = args.topicPath ? resolve(args.topicPath) : resolve(outDir, 'topic_repos.json')
      let repos = []
      try { repos = JSON.parse(readFileSync(topicPath, 'utf8')) } catch { repos = [] }
      if (exec.signal?.aborted) throw exec.signal.reason ?? new Error('aborted')

      const summary = summarize(rows, repos)
      const ranked = shortlist(rows, { limit: args.shortlistSize ?? cfg.shortlistSize })

      const statsPath = resolve(outDir, 'stats.json')
      const ledgerPath = resolve(outDir, 'ledger.csv')
      const shortlistPath = resolve(outDir, 'shortlist.csv')
      const briefPath = resolve(outDir, 'brief.md')
      ensureDir(statsPath)
      writeFileSync(statsPath, JSON.stringify({ generatedAt: new Date().toISOString(), summary, shortlist: ranked }, null, 2), 'utf8')
      writeFileSync(ledgerPath, toCsv(ledgerRows(rows.map((r) => ({ ...r, buckets: undefined, flags: undefined }))), LEDGER_COLUMNS), 'utf8')
      writeFileSync(shortlistPath, toCsv(ledgerRows(ranked), LEDGER_COLUMNS), 'utf8')
      writeFileSync(briefPath, renderBrief({ summary, shortlist: ranked }), 'utf8')

      return {
        statsPath, ledgerPath, shortlistPath, briefPath,
        window: summary.window,
        totals: summary.totals,
        attention: summary.attention,
        authors: { total: summary.authors.total, onePostShare: summary.authors.onePostShare, top10ShareOfPosts: summary.authors.top10ShareOfPosts },
        topBuckets: summary.buckets.slice(0, 6),
        duplicateClusters: summary.duplicates.slice(0, 5).map((c) => ({ size: c.size, authors: c.authors, titles: c.posts.map((p) => p.title.slice(0, 60)) })),
        shortlist: ranked.slice(0, 10).map((r) => ({ id: r.id, title: r.title, url: r.url, upvotes: r.upvotes, comments: r.comments, adoption: r.adoption })),
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'radar_repo_check',
    description:
      'Verify candidate plugin repositories: stars, last activity, license, whether the README documents `dsh plugin add`, whether the package declares a dsh bundle ' +
      'and a DSH version range. Use it on the shortlist before recommending anything; community upvotes alone do not prove a plugin installs.',
    parameters: {
      repos: { type: 'array', items: { type: 'string' }, required: true, description: 'Repo refs: "owner/name" or full GitHub URLs.' },
      limit: { type: 'number', description: 'Max repos to check, default 40.' },
      outDir: { type: 'string', description: 'Where to write repo_checks.csv.' },
    },
    output: OUTPUT_OBJECT,
    timeoutMs: 900000,
    async execute(args, exec) {
      const outDir = abs(args.outDir ?? cfg.outDir)
      const checks = await checkRepos(args.repos, { signal: exec.signal, limit: args.limit ?? 40 })
      const csvPath = resolve(outDir, 'repo_checks.csv')
      ensureDir(csvPath)
      writeFileSync(csvPath, toCsv(
        checks.map((c) => ({
          repo: c.repo,
          stars: c.stars ?? '',
          ageDays: c.ageDays ?? '',
          license: c.license ?? '',
          integrationDepth: c.integrationDepth ?? '',
          score: c.score?.total ?? '',
          install: c.readme?.hasInstallCommand ?? false,
          bundle: c.readme?.hasBundle ?? false,
          error: c.error ?? '',
          url: c.url ?? `https://github.com/${c.repo}`,
        })),
        ['repo', 'stars', 'ageDays', 'license', 'integrationDepth', 'score', 'install', 'bundle', 'error', 'url'],
      ), 'utf8')
      return {
        csvPath,
        checked: checks.length,
        results: checks.map((c) => ({
          repo: c.repo,
          url: c.url,
          stars: c.stars,
          ageDays: c.ageDays,
          license: c.license,
          integrationDepth: c.integrationDepth,
          score: c.score?.total,
          parts: c.score?.parts,
          flags: [
            c.archived ? '已归档' : null,
            c.readme && !c.readme.hasInstallCommand ? 'README 未给出 dsh plugin add 安装方式' : null,
            c.readme && !c.readme.hasBundle ? '未见 dsh.bundle / cordis.patch 声明' : null,
            c.license ? null : '未声明 License',
            c.ageDays !== null && c.ageDays > 120 ? `${c.ageDays} 天未更新` : null,
            c.error ? `抓取失败：${c.error}` : null,
          ].filter(Boolean),
        })),
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'radar_post',
    description:
      'Turn one verified plugin repo into publishable copy: a "Show Your Plugins!" post draft (title in the DSH｜project｜one-liner format, ' +
      'non-official disclaimer, install command, verification fields) or a short weekly-digest entry. Reports the hard-gate verdict ' +
      '(install command + dsh.bundle + licence) so a draft is never published on incomplete evidence.',
    parameters: {
      repo: { type: 'string', required: true, description: 'Repo ref: "owner/name" or full GitHub URL.' },
      angle: { type: 'string', description: 'One-line positioning. Defaults to a category guess from the repo name.' },
      scenario: { type: 'string', description: 'One concrete use case. Leave empty to get a fill-in placeholder.' },
      numbers: { type: 'string', description: 'One verifiable number or before/after, if the author gave one.' },
      role: { type: 'string', enum: ['curator', 'author'], description: 'curator (default) writes "community roundup, not an official review"; author writes the non-official-project disclaimer.' },
      ref: { type: 'string', description: 'Optional commit/tag to pin in the github: install command.' },
      format: { type: 'string', enum: ['post', 'digest'], description: '"post" for a discussion post draft, "digest" for a weekly entry. Default post.' },
      outDir: { type: 'string', description: 'Where to write the draft markdown.' },
    },
    output: OUTPUT_OBJECT,
    timeoutMs: 120000,
    async execute(args, exec) {
      const outDir = abs(args.outDir ?? cfg.outDir)
      const check = await checkRepo(args.repo, { signal: exec.signal })
      const verdict = gate(check)
      const draft = (args.format ?? 'post') === 'digest'
        ? { title: `${check.repo.split('/')[1]} 周报条目`, body: renderDigestEntry({ check, angle: args.angle }), checklist: [] }
        : renderPostDraft({ check, angle: args.angle, scenario: args.scenario, numbers: args.numbers, role: args.role ?? 'curator', ref: args.ref ?? '' })

      const draftPath = resolve(outDir, `post_${check.repo.split('/')[1]}.md`)
      ensureDir(draftPath)
      writeFileSync(draftPath, `# ${draft.title}\n\n${draft.body}\n`, 'utf8')
      return {
        draftPath,
        gate: verdict,
        repo: {
          repo: check.repo,
          stars: check.stars,
          license: check.license ?? '',
          integrationDepth: check.integrationDepth,
          score: check.score?.total,
        },
        title: draft.title,
        titleLength: draft.title.length,
        body: draft.body,
        checklist: draft.checklist,
      }
    },
  }))
}
