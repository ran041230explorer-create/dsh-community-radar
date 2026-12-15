# dsh-community-radar · DSH 插件社区雷达

[English](README.md) | 中文

> 非官方项目，由社区成员独立开发和维护。

把 DeepSeek Harness 插件社区的两处入口——Discussions 的 **Show Your Plugins!** 分类和 GitHub 的 **dsh-plugin** 话题——变成一份可排序、可引用的台账：谁在发、发了什么、有没有人回应、哪些是真的能装。

它不替你做判断，它把判断需要的数字和证据先摆好。

## 谁用、用来干什么

这个插件是给 **DSH 运营人员**（产品运营、开发者关系、社区维护）用的内部工具，不是给社区作者用的发布工具。它要交付的是三样东西：

1. **一份能直接引用的社区简报**（`brief.md`）：供给节奏、注意力集中度、选题结构、重复与竞争簇，每个数字都带口径和时间窗。
2. **一份分层的候选清单**（`shortlist.csv` / 合并后的 `candidates.csv`）：先按社区信号初筛，再用仓库证据打分，最后过"安装命令 + `dsh.bundle` + License"三道硬门槛。
3. **一份能直接发的文案**（`radar_post` 生成的帖子草稿或周报条目）：标题按社区模板，正文带非官方声明、安装命令和核验字段，运营只需补一句真实场景。

## 5 分钟上手：三个典型任务

装好插件、开一个新会话，直接说下面三句话即可（工具名不需要记参数，缺省值就是全量）：

| 你想做的事 | 直接对 DSH 说 | 拿到什么 |
| --- | --- | --- |
| 摸一遍社区现状 | "用 radar_collect 抓全 Show Your Plugins，再 radar_analyze，把零回复占比和选题错配讲清楚" | `brief.md` + `stats.json` + `ledger.csv` |
| 找这周值得推的插件 | "把 shortlist 前 15 个交给 radar_repo_check，只留安装命令、dsh.bundle、License 三项齐全的" | `repo_checks.csv` + 过门槛名单 |
| 写一条能发的帖子 | "用 radar_post 给 xxx/yyy 写一条帖子草稿，场景是……" | `post_yyy.md`（标题、正文、检查项） |

## 产出长什么样（运行样例）

本仓库附带的 `examples/2026-12/` 是一次真实全量运行（2026-09-16 → 12-15，1,000 个帖子、44 条候选、14 条过门槛）的产出，可直接对照：

- `brief.md`：六节简报，开头一句话结论带两个数字；
- `candidates.csv`：讨论区与话题页两源合并的 44 条候选，`source` 列区分来源，`score` 为仓库评分；
- `post_dsh-market.md`：由 `radar_post` 生成的帖子草稿，运营只需补场景。

## 为什么需要它

社区每周新增几十到上百个插件帖，但注意力极薄：我抓的 1,000 个帖子里，77% 没有一条回复，中位数是 1 个 Upvote、0 条评论，最高也只有 8 个 Upvote。分类规则说"项目排序完全依据社区 Upvote"，而这个信号在事实上已经失效。与此同时，`dsh-plugin` 话题下有近 4 万个仓库，按星标排序的前 200 个里三成多和 DSH 无关。

于是"发现好插件"变成三件体力活：把帖子收全、把噪音和重复剔掉、把候选真的装一遍看看。这个插件把前两件自动化，第三件给出可复核的检查项。

## 四个工具

| 工具 | 做什么 | 产出 |
| --- | --- | --- |
| `radar_collect` | 抓取分类全部帖子（默认 40 页 ≈ 1,000 帖），可选抓 `dsh-plugin` 话题 | `discussions.json` / `.csv`、`topic_repos.json` |
| `radar_analyze` | 计算供给节奏、注意力集中度、选题结构、重复/竞争簇，并给候选排序 | `stats.json`、`ledger.csv`、`shortlist.csv`、`brief.md` |
| `radar_repo_check` | 核验候选仓库：星标、最近提交、License、README 是否给出 `dsh plugin add`、`package.json` 是否声明 `dsh.bundle` 与 `engines.dsh` | `repo_checks.csv` + 逐项得分 |
| `radar_post` | 把一条已核验的仓库变成帖子草稿（模板标题、非官方声明、安装命令、核验字段）或周报条目；同时给出硬门槛结论 | `post_<项目名>.md` + 检查项清单 |

工具之间用文件衔接：`radar_analyze` 读 `radar_collect` 写下的 `discussions.json`，所以你可以只重跑其中一步。
`radar_post` 会先自己跑一遍仓库核验，因此它给出的文案和核验结论一定对得上同一时刻的仓库状态。

## 安装

```shell
dsh plugin --profile web add dsh-community-radar
dsh web
```

或从 GitHub 直接安装源码包：

```shell
dsh plugin --profile web add github:<你的账号>/dsh-community-radar#<commit>
```

git 安装拉的是源码而不是构建产物，本包是纯 ESM、不需要构建步骤，装上即可用。

## 配置

在 profile 的 `cordis.yml` 或本包的 `cordis.patch.yml` 里改：

```yaml
- insert:
    - id: community-radar
      name: dsh-community-radar
      config:
        outDir: .dsh-radar        # 数据集与报告目录，相对路径按宿主工作目录解析
        category: show-your-plugins
        maxPages: 40              # 每页 26 帖
        includeTopic: true
        shortlistSize: 30
```

改了 `config` 会触发插件热替换，注册的工具会随旧实例一起清理。

## 典型用法

在会话里直接说：

> 用 radar_collect 抓一下 Show Your Plugins 的全部帖子，然后 radar_analyze，把重复发帖的簇和零回复的选题列出来。

> 把 shortlist 前 10 个的仓库地址交给 radar_repo_check，列出没写安装命令、没声明 License 的。

## 口径与局限

- 只读公开页面，不需要 token；设置了 `GITHUB_TOKEN` 环境变量会提高速率上限。
- 列表页可见的信号只有 Upvote、评论数、作者、创建时间。评论正文、维护者是否回复、帖子是否被官方转发，都不在数据集里——需要逐帖抓取。
- 选题归类基于标题关键词，21% 的帖子归不进任何一类，这本身是"标题看不出功能"的证据，不是 bug。
- 相似度聚类（Jaccard ≥ 0.5）会把"同一项目的多次更新"和"不同作者的同类插件"混在一起，人工复核时必须分开处理。
- 得分是启发式权重，用于排序与解释，不代表官方评价。

## 开发

```shell
npm install     # 只为测试安装 devDependencies
npm test        # 用桩注册表跑通三个工具，不接触运行中的 DSH
```

`test/smoke.mjs` 用一个最小的 `ctx.tools.register` 桩加载插件，然后依次调用三个工具，验证解析、统计和报告渲染。改动 `src/` 后跑一次即可。

## 许可

MIT。
