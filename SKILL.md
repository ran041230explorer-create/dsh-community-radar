---
name: dsh-plugin-community-radar
description: Survey the DeepSeek Harness plugin community (Discussions "Show Your Plugins!" + the dsh-plugin topic), rank candidates, verify that they install, and write a brief that separates measurement from claim. Use when asked to find good DSH plugins, track the plugin ecosystem, spot crowded or empty niches, pick plugins worth recommending, or produce a periodic community report.
---

# DSH Plugin Community Radar

The tools give you numbers; this file gives you the rules for turning them into a judgement. Never publish a ranking the tools produced without applying these rules.

## Pipeline

1. **Scope.** Fix the window, the category, and whether the topic is in scope. Say all three in the output.
2. **Collect** — `radar_collect`. A full census is ~40 pages / ~1,000 posts and takes a few minutes. Do not sample unless the user asks for a smoke test.
3. **Analyze** — `radar_analyze`. Read `brief.md` before writing anything yourself; it already carries the quotable numbers.
4. **Verify** — `radar_repo_check` on the shortlist. Community signal alone is not evidence that a plugin installs.
5. **Write.** Numbers first, then findings, then recommendations. Every claim carries an id, a date and a link.
6. **Draft** — `radar_post` for each pick. The copy inherits the verification fields, so a stale check shows up in the draft, not in the community.

## Judgement rules

**Upvotes are not a ranking, because nobody votes.** In the 2026-09 → 2026-12 window the median post had 1 upvote and the maximum was 8. Treat upvotes as a weak tiebreaker, never as the primary key. Rank on a composite: adoption (log-scaled upvotes and comments), installation evidence, maintenance recency, documentation, licence.

**Count authors, not posts.** 84.5% of authors posted exactly once, so post counts mostly measure reach; but a single author can also dump fifteen plugins in one day and push everyone else off the first page. Always report both the author count and the largest single-day batch.

**Separate "same project, new version" from "different author, same idea".** The duplicate clusters contain both. The first is maintenance and belongs in a changelog; the second is a crowded niche and belongs in a recommendation ("this space already has four entrants; the differentiator is the seam, not the feature").

**Zero replies is the default, not a failure of a particular post.** 77% of posts get none. When you report a "quiet" topic, compare it against that baseline; when you report a "hot" one, name who is doing the talking.

**A real use case has four parts:** a concrete scenario, a before/after or a number, the DSH surface it hooks (`ctx.tools`, `conversation.composer.dock`, `shell.overlay`, a settings slot), and something a reader could reproduce. Posts with a screenshot and an install command clear the first bar; posts with a version range and a changelog clear the second. "很好用" is not a use case.

**Check the install path before recommending.** `package.json` declaring `dsh.bundle` plus a `dsh plugin add` line in the README is the minimum. Missing licence is a real risk for anyone who installs it. A DSH version range (`engines.dsh`) is what tells a reader whether it will still work next month.

**Two pools, one gate.** A shortlist built only from discussions misses the starred repos nobody has written about; a list built only from the topic is full of unrelated popular projects. Merge both, then apply the same hard gate (install command + `dsh.bundle` + licence) to each. In the 2026-12 run the two pools scored almost the same (median 62 vs 67) while their star medians differed by two orders of magnitude — that gap is the story, not the ranking.

**Write copy that can be checked.** A post draft must carry: the template title (`DSH｜project｜one line`, ≤ 60 chars), the non-official disclaimer as the first line, a copy-paste install command, the verification fields with a date, and exactly one concrete scenario. Never invent the scenario or the numbers; leave a 【待补】 placeholder instead. A duplicate repo name under two owners (e.g. `dsh-purge` at 18k and 7k stars) must be resolved to the upstream before drafting.

**Label what you cannot see.** Comment bodies, maintainer replies, whether a project was actually used, whether an upvote was solicited — none of that is in the dataset. Write 【数据】 for what you measured, 【用户说法】 for what a post claims, 【推断】 for your reading. Never promote the third into the first.

## Output shape

- **一句话结论** — one sentence with two numbers.
- **供给与节奏** — monthly table, peak week, batch-posting outliers.
- **注意力** — zero-reply share, median, Gini, who gets the replies.
- **选题结构** — buckets, plus the share of titles that fit none (that share is a finding).
- **重复与竞争簇** — the clusters worth naming, split into versions vs competitors.
- **候选清单** — ranked, with the reason for each rank and the verification result.
- **方法与局限** — what the data cannot show.

## Pitfalls

- The topic page rate-limits hard; use the search API (`topic:dsh-plugin`, 100 per page, ~10 requests/minute unauthenticated).
- `dsh-plugin` is polluted: unrelated popular repos carry the tag, and they have *more* stars than the real plugins. Never rank the topic by stars without filtering for DSH evidence.
- Titles over 80 characters get truncated in the list view; flag them when you recommend a post format.
- A post's repo link may not match its title (renames happen). Verify before quoting the repo as "the project".
- Do not turn the brief into a leaderboard of people. Name projects; describe authors by role ("一位单日发布 15 个插件的作者"), not as targets.
