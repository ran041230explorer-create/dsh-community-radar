// Smoke test: loads the plugin against a stub tool registry, then exercises the tools end to end.
// `npm test` needs the devDependencies installed; it never touches a running DSH host.
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'

const registered = new Map()
const ctx = {
  tools: { register: (def) => { registered.set(def.name, def); return () => registered.delete(def.name) } },
}

apply(ctx, { outDir: 'unused', maxPages: 40, includeTopic: true, shortlistSize: 30 })
console.log('registered tools:', [...registered.keys()].join(', '))

const dir = mkdtempSync(join(tmpdir(), 'radar-'))
const signal = new AbortController().signal
const exec = { signal }

// 1. collect two pages only — enough to prove the parser, cheap on rate limits
const collected = await registered.get('radar_collect').execute({ outDir: dir, maxPages: 2, includeTopic: false }, exec)
console.log('collect:', JSON.stringify({ posts: collected.posts, authors: collected.authors, window: collected.window }))
if (collected.posts < 20) throw new Error('parser returned too few posts')

// 2. analyze
const analysis = await registered.get('radar_analyze').execute({ datasetPath: collected.datasetPath, outDir: dir }, exec)
console.log('analyze:', JSON.stringify({ totals: analysis.totals, attention: analysis.attention }))
if (!existsSync(analysis.briefPath)) throw new Error('brief not written')
const brief = readFileSync(analysis.briefPath, 'utf8')
if (!brief.includes('DSH 插件社区雷达简报')) throw new Error('brief has no header')

// 3. repo check on two well-known plugin repos
const checks = await registered.get('radar_repo_check').execute({ repos: ['Contexera/dsh-agent-team', 'xiaoshenming/dsh-next-hint'], limit: 2, outDir: dir }, exec)
console.log('repo_check:', JSON.stringify(checks.results.map((r) => ({ repo: r.repo, stars: r.stars, score: r.score, depth: r.integrationDepth }))))

// 4. post draft from the same verified repo
const draft = await registered.get('radar_post').execute({ repo: 'Contexera/dsh-agent-team', scenario: '把多智能体编排搬进一次会话', outDir: dir }, exec)
console.log('radar_post:', JSON.stringify({ gate: draft.gate, title: draft.title, titleLength: draft.titleLength }))
if (!draft.gate.pass) throw new Error('expected dsh-agent-team to pass the hard gate')
if (draft.titleLength > 60) throw new Error('title exceeds the 60-char list limit')
if (!/非官方|社区整理/.test(draft.body)) throw new Error('draft lost its disclaimer')
if (!existsSync(draft.draftPath)) throw new Error('draft not written')

console.log('\nOK — artifacts in', dir)
