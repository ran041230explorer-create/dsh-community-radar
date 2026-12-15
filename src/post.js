// Post-copy rendering: turn one verified candidate into either a discussion post
// (follows the "Show Your Plugins!" template) or a weekly-digest entry.
//
// The template is deterministic on purpose: operators should be able to diff two
// drafts, and every claim in the copy must trace back to a field in the check.

const PROJECT = 'DeepSeek Harness'
const TEMPLATE_HINT = '标题格式：DSH｜项目名｜一句话（≤ 60 字符，超出会被列表页截断）'

/** Hard gate: all three must hold before we recommend anything publicly. */
export function gate(c) {
  const install = Boolean(c?.readme?.hasInstallCommand)
  const bundle = Boolean(c?.readme?.hasBundle)
  const license = Boolean(c?.license)
  const missing = [
    install ? null : 'README 未给出 dsh plugin add',
    bundle ? null : 'package.json 未声明 dsh.bundle',
    license ? null : '未声明 License',
  ].filter(Boolean)
  return { pass: missing.length === 0, missing }
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

function oneLiner(c, angle) {
  if (angle) return clean(angle)
  const name = c.repo.split('/')[1]
  const kind = /agent|team|multi|delegate/i.test(name)
    ? 'DSH 多智能体协作'
    : /sidebar|ui|theme|wallpaper|widget|pet/i.test(name)
    ? 'DSH 界面增强'
    : /market|hub|store/i.test(name)
      ? 'DSH 插件市场'
      : /purge|clean|balance|cost/i.test(name)
        ? 'DSH 清理与成本管理'
        : /mcp|connector|routing|model/i.test(name)
          ? 'DSH 连接与模型路由'
          : 'DSH 能力扩展'
  return kind
}

function truncateTitle(s, max = 60) {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`
}

function factsBlock(c) {
  const lines = [
    `- 仓库：${c.url ?? `https://github.com/${c.repo}`}`,
    `- 集成方式：${c.integrationDepth ?? 'unclear'}${c.integrationDepth === 'bundle+install' ? '（Cordis 插件包，可用 dsh plugin add 安装）' : ''}`,
    `- License：${c.license || '未声明'}`,
    `- 最近更新：${c.ageDays === null || c.ageDays === undefined ? '未知' : `${c.ageDays} 天前`}`,
    `- 核验评分：${c.score?.total ?? '—'} / 100（安装 15 + bundle 10 + 版本区间 10 + 文档 15 + License 10 + 维护 20 + 星标 20）`,
    `- 核验日期：${new Date().toISOString().slice(0, 10)}`,
  ]
  return lines.join('\n')
}

/**
 * Render a community post draft.
 * @param {object} input
 * @param {object} input.check  result of checkRepo()
 * @param {string} [input.angle] one-line positioning
 * @param {string} [input.scenario] concrete use case, from the README or the author's post
 * @param {string} [input.numbers] before/after numbers, if any
 * @param {string} [input.curator] who is recommending (role, not personal handle)
 */
export function renderPostDraft({ check: c, angle, scenario, numbers, curator = '社区运营整理', role = 'curator', ref = '' }) {
  const name = c.repo.split('/')[1]
  const one = oneLiner(c, angle)
  const title = truncateTitle(`DSH｜${name}｜${one}`)
  const scenarioText = clean(scenario) || '【待补：一个具体场景，例如"我用它把 40 个仓库的 PR 状态同步到看板"】'
  const numbersText = clean(numbers) || '【待补：一个可验证的数字或前后对比，没有就写"尚未实测"】'
  const disclaimer = role === 'author'
    ? '> 非官方项目，由社区成员独立开发和维护。'
    : '> 社区整理，非官方评价。以下信息来自公开仓库与核验记录，核验日期见文末。'
  const npmName = c.packageJson?.name ?? ''
  const fromGit = `github:${c.repo}${ref ? `#${ref}` : ''}`
  const installLines = [
    '# 从 GitHub 安装（本包为纯 ESM，无构建步骤；生产环境建议把 #main 换成具体 commit）',
    `dsh plugin --profile web add ${fromGit}`,
    ...(npmName && npmName !== c.repo ? [`# 已发布到 npm 时也可以：`, `dsh plugin --profile web add ${npmName}`] : []),
  ]
  const body = [
    disclaimer,
    '',
    `**项目地址：** ${c.url ?? `https://github.com/${c.repo}`}`,
    '',
    `**它解决什么：** ${one}。${scenarioText}`,
    '',
    `**核验结果：** ${c.integrationDepth === 'bundle+install' ? 'README 给出安装命令，package.json 声明 dsh.bundle，属于标准 Cordis 插件包。' : '集成方式需要按 README 再确认一次。'}${c.license ? `License 为 ${c.license}。` : '未声明 License，安装前请自行评估。'}`,
    '',
    `**怎么装：**`,
    '```shell',
    ...installLines,
    '```',
    '',
    `**值得注意：** ${numbersText}`,
    '',
    factsBlock(c),
    '',
    `—— ${curator}`,
  ].join('\n')

  return {
    title,
    titleLength: title.length,
    template: TEMPLATE_HINT,
    body,
    checklist: [
      title.length <= 60 ? '标题长度合规' : `标题 ${title.length} 字符，超过 60 会被截断`,
      /^DSH｜/.test(title) ? '标题用了 DSH｜项目｜一句话 格式' : '标题未用推荐格式',
      role === 'author' ? '正文首行有非官方项目声明' : '正文首行有"社区整理、非官方评价"声明',
      /dsh plugin (--profile \S+ )?add/.test(body) ? '正文含安装命令' : '正文缺安装命令',
      /github:\S+/.test(body) ? '安装命令走 github: 源，不假设 npm 发布' : '安装命令形式待确认',
      '核验字段与核验日期已附',
    ],
  }
}

/** Weekly digest entry: shorter, no install block, links back to the full check. */
export function renderDigestEntry({ check: c, angle, reason }) {
  const name = c.repo.split('/')[1]
  const one = oneLiner(c, angle)
  return [
    `### ${name} · ${one}`,
    `- 仓库：${c.url ?? `https://github.com/${c.repo}`}`,
    `- 为什么值得看：${clean(reason) || '【待补：一句话说清它比同类好在哪】'}`,
    `- 核验：评分 ${c.score?.total ?? '—'} / 100；${c.integrationDepth ?? 'unclear'}；License ${c.license || '未声明'}；${c.ageDays ?? '?'} 天前更新`,
    `- 缺口：${gate(c).pass ? '证据齐全，可直接推荐' : gate(c).missing.join('；')}`,
  ].join('\n')
}
