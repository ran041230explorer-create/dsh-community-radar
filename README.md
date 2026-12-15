# dsh-community-radar

[中文](README.zh.md) | English

> Unofficial project, independently developed and maintained by community members.

Turns the two entry points of the DeepSeek Harness plugin community — the **Show Your Plugins!** Discussions category and the **dsh-plugin** GitHub topic — into a ledger you can rank and quote: who posts, what they post, whether anyone answers, and which of them actually install.

## Who it is for

DSH operators — product ops, developer relations, community maintainers — not plugin authors. It produces three deliverables:

1. a citable brief (`brief.md`) with supply rhythm, attention concentration, topic mix and duplicate clusters;
2. a layered candidate list (`shortlist.csv`, merged `candidates.csv`) that survives a hard gate: install command + `dsh.bundle` + licence;
3. publishable copy (`radar_post`): a post draft in the community template, or a weekly-digest entry.

## Five-minute start

| Goal | Say this in a session | You get |
| --- | --- | --- |
| Size up the community | "Collect the whole category with radar_collect, then radar_analyze; explain the zero-reply share and the topic mismatch." | `brief.md`, `stats.json`, `ledger.csv` |
| Find this week's picks | "Run radar_repo_check on the top 15 of the shortlist and keep only those with install command, dsh.bundle and licence." | `repo_checks.csv`, gate-passing list |
| Draft a post | "Use radar_post on owner/name; the scenario is …" | `post_name.md` with title, body, checklist |

## Example run

`examples/2026-12/` holds one real full run (2026-09-16 → 12-15: 1,000 posts, 44 candidates, 14 passing the gate): the brief, the merged candidate table, and a generated post draft.

## Why

The category gains dozens of plugin posts a week, but attention is thin. Across the 1,000 posts collected for this release, 77% have no reply at all, the median post has 1 upvote and 0 comments, and the most upvoted post has 8. The category guidelines say projects are ranked solely by community upvotes — that signal is, in practice, dead. Meanwhile the `dsh-plugin` topic holds ~39,000 repos, and more than a third of the top 200 by stars have nothing to do with DSH.

So "finding good plugins" becomes manual labour: collect everything, strip noise and duplicates, then actually try to install the survivors. This plugin automates the first two and gives the third a repeatable checklist.

## Tools

| Tool | What it does | Output |
| --- | --- | --- |
| `radar_collect` | Walks the whole category (40 pages ≈ 1,000 posts), optionally the topic | `discussions.json` / `.csv`, `topic_repos.json` |
| `radar_analyze` | Supply rhythm, attention concentration, topic mix, duplicate clusters, ranked shortlist | `stats.json`, `ledger.csv`, `shortlist.csv`, `brief.md` |
| `radar_repo_check` | Stars, last activity, licence, `dsh plugin add` in README, `dsh.bundle` and `engines.dsh` in package.json | `repo_checks.csv` + per-item scores |
| `radar_post` | One verified repo → post draft (template title, disclaimer, install block, verification fields) or digest entry, plus the hard-gate verdict | `post_<name>.md` + checklist |

## Install

```shell
dsh plugin --profile web add dsh-community-radar
dsh web
```

Pure ESM, no build step, so a git install works too:

```shell
dsh plugin --profile web add github:<you>/dsh-community-radar#<commit>
```

## Configure

```yaml
- insert:
    - id: community-radar
      name: dsh-community-radar
      config:
        outDir: .dsh-radar
        maxPages: 40
        includeTopic: true
        shortlistSize: 30
```

## Limits

- Public pages only, no credentials; `GITHUB_TOKEN` raises the rate limit if present.
- The list page exposes upvotes, comment count, author and date — not comment bodies or maintainer replies.
- Topic bucketing is keyword-based on titles; 21% of posts fit no bucket, which is itself evidence that titles do not say what the plugin does.
- The similarity clustering (Jaccard ≥ 0.5) mixes "same project, new version" with "different author, same idea"; separate them by hand.
- Scores are heuristic weights for ranking and explanation, not an official rating.

## Develop

```shell
npm install
npm test
```

MIT.
