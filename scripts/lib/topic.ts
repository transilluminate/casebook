/**
 * `pnpm topic [name]`: where a topic is up to, read from the repo, and the next stage of docs/new-topic/README.md.
 * The guide stays the one place the stages are written; this finds the right one and says what the repo shows.
 * Topic plans, claims lists and playtest reports live outside the repo, so it says so rather than guess.
 */
import type { Content, LoadedCase, LoadedPathway } from './loaded-content.ts';
import type { Problem } from './problems.ts';

export const GUIDE = 'docs/new-topic/README.md';
const LIVE = 'https://transilluminate.org/casebook';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface Stage {
  n: number;
  title: string;
  body: string;
}

/** The guide's stages: each "### N. Title" heading, and its text up to the next heading. */
export function stagesOf(guide: string): Stage[] {
  const stages: Stage[] = [];
  for (const part of guide.split(/^(?=### )/m)) {
    const m = /^### (\d+)\. (.+)\n([\s\S]*)$/.exec(part);
    if (m) stages.push({ n: Number(m[1]), title: m[2]!.trim(), body: m[3]!.trim() });
  }
  return stages;
}

export function stageText(guide: string, n: number): string {
  const stage = stagesOf(guide).find((s) => s.n === n);
  return stage ? `── Stage ${stage.n}. ${stage.title} (from ${GUIDE}) ──\n\n${stage.body}` : `${GUIDE} has no stage ${n}.`;
}

interface Topic {
  name: string;
  cases: LoadedCase[];
  pathways: LoadedPathway[];
  problems: Problem[];
}

function topicOf(content: Content, problems: Problem[], name: string): Topic {
  const cases = content.cases.filter((c) => !c.isExample && c.topic === name);
  const ids = new Set(cases.map((c) => c.id));
  const pathways = content.pathways.filter(
    (p) => !p.isExample && (p.topic === name || (p.meta?.cases ?? []).some((id) => ids.has(id))),
  );
  const files = new Set(pathways.map((p) => p.file));
  return {
    name,
    cases,
    pathways,
    problems: problems.filter((p) => p.file.startsWith(`content/cases/${name}/`) || files.has(p.file)),
  };
}

const statusOf = (c: LoadedCase) => c.meta?.status ?? 'unreadable';

/** The stage a topic has reached, from what the repo shows, and why. */
export function whereItIs(t: Topic): { stage: number | null; why: string } {
  const errors = t.problems.filter((p) => p.level === 'error').length;
  const listed = new Set(t.pathways.flatMap((p) => p.meta?.cases ?? []));
  const unlisted = t.cases.filter((c) => !listed.has(c.id));
  if (!t.cases.length && !t.pathways.length)
    return {
      stage: 1,
      why: 'Nothing in the repo yet. Stages 1–3 (where it fits, outcomes, storyboards) come before any files.',
    };
  if (!t.cases.length) return { stage: 4, why: 'A pathway, but no cases yet: build them with pnpm new:case.' };
  if (errors) return { stage: 4, why: `Building: pnpm check finds ${errors} error(s) in this topic.` };
  if (!t.pathways.length) return { stage: 4, why: 'Building: no pathway lists these cases yet.' };
  if (unlisted.length) return { stage: 4, why: `Building: ${unlisted.length} case(s) in no pathway.` };
  const pathwayStatus = new Set(t.pathways.map((p) => p.meta?.status));
  if (t.cases.some((c) => statusOf(c) === 'draft') || pathwayStatus.has('draft'))
    return {
      stage: 5,
      why: 'Drafts that pass pnpm check. Stage 5 (claims list) and 6 (AI playtests) leave nothing in the repo: if both are done, go to stage 7.',
    };
  if (t.cases.some((c) => statusOf(c) === 'review') || pathwayStatus.has('review'))
    return { stage: 7, why: 'In review: the pathway is live by its link alone, bannered "Unreviewed".' };
  return { stage: null, why: 'Published. Each case comes off the site when its clinical review lapses.' };
}

function table(rows: string[][]): string[] {
  const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
  return rows.map(
    (r) =>
      '  ' +
      r
        .map((cell, i) => cell.padEnd(widths[i]!))
        .join('  ')
        .trimEnd(),
  );
}

/** References the topic's cases cite (in case.yaml or with # ref: in the story) that no one has opened and dated. */
function uncheckedRefs(content: Content, cases: LoadedCase[]): { cited: number; unchecked: string[] } {
  const cited = new Set<string>();
  for (const c of cases) {
    for (const r of c.meta?.refs ?? []) cited.add(r);
    for (const m of c.inkSource.matchAll(/#\s*ref:\s*([a-z0-9-]+)/g)) cited.add(m[1]!);
  }
  const unchecked = [...cited].filter((r) => content.refs[r] && content.refs[r].last_checked === null).sort();
  return { cited: cited.size, unchecked };
}

/** A pathway's topic outcomes, each with the cases that serve it: for an author or reviewer to see the coverage. */
function outcomesOf(content: Content, p: LoadedPathway): string[] {
  const outcomes = p.meta?.outcomes ?? [];
  if (!outcomes.length)
    return [
      `  Topic outcomes: none yet, which is fine early on. What should learners be able to do by the end? Rough ones are enough: add them to ${p.file} (see content/_examples/pathway.yaml), cite their ids in each case.yaml outcomes:, and redraft them from the storyboards.`,
    ];
  const cases = (p.meta?.cases ?? []).map((id) => content.cases.find((c) => c.id === id && !c.isExample));
  return [
    '  Topic outcomes (for authors and reviewers; learners never see them), and the cases that serve each:',
    ...outcomes.map((o) => {
      const by = cases.filter((c) => c?.meta?.outcomes.includes(o.id)).map((c) => c!.id);
      return `    ${o.id}  ${o.text}${o.serves.length ? ` [${o.serves.join(', ')}]` : ''}\n        ${by.length ? by.join(', ') : 'NO CASE YET'}`;
    }),
    '  When the topic grows, check these still say what the cases teach.',
  ];
}

export function topicReport(content: Content, problems: Problem[], name: string, guide: string): string {
  const t = topicOf(content, problems, name);
  const out: string[] = [`Topic: ${name}`, ''];

  for (const p of t.pathways) {
    const at = `/casebook/v1/${p.course}/${p.topic}/`;
    const status = p.meta?.status ?? 'unreadable';
    out.push(`Pathway ${p.file} (${status})`);
    out.push(`  Preview: pnpm dev --drafts, then ${at}`);
    if (status !== 'draft') out.push(`  Live: ${LIVE}/v1/${p.course}/${p.topic}/${status === 'review' ? ' (by link only)' : ''}`);
    const peers = p.meta?.peer_review ?? [];
    if (status !== 'draft')
      out.push(`  Peer reviews recorded: ${peers.length ? peers.map((r) => `${r.by} (${r.on})`).join(', ') : 'none yet'}`);
    out.push(...outcomesOf(content, p));
    out.push('');
  }

  if (t.cases.length) {
    const order = t.pathways.flatMap((p) => p.meta?.cases ?? []);
    const rank = (c: LoadedCase) => (order.includes(c.id) ? order.indexOf(c.id) : order.length);
    const cases = [...t.cases].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
    const rows = [['Case', 'Tier', 'Status', 'pnpm check', 'Review']];
    for (const c of cases) {
      const mine = t.problems.filter((p) => p.file.startsWith(`${c.dir}/`));
      const errors = mine.filter((p) => p.level === 'error').length;
      const warnings = mine.length - errors;
      const check = errors ? `${errors} error(s)` : warnings ? `${warnings} warning(s)` : '✓';
      const review = c.review
        ? `due ${c.review.due}${c.review.lapsed ? ', LAPSED' : c.review.dueSoon ? ', soon' : ''}`
        : order.includes(c.id)
          ? ''
          : 'in no pathway';
      rows.push([c.id, c.meta?.tier ?? '?', statusOf(c), check, review]);
    }
    out.push(...table(rows), '');
    out.push(`  Each case: pnpm play <case-id>, or /casebook/v1/drafts/all-cases/?case=<case-id> with pnpm dev --drafts`);
    const refs = uncheckedRefs(content, t.cases);
    if (refs.unchecked.length)
      out.push(
        `  References not yet opened and dated (last_checked in content/refs/): ${refs.unchecked.length} of ${refs.cited}: ${refs.unchecked.join(', ')}`,
      );
    out.push('');
  }

  const pathwayProblems = t.problems.filter((p) => !p.file.startsWith('content/cases/'));
  if (pathwayProblems.length) out.push(`Pathway problems: ${pathwayProblems.length}. Run pnpm check for the details.`, '');

  const { stage, why } = whereItIs(t);
  out.push(`Where it is: ${why}`);
  if (t.cases.length || t.pathways.length)
    out.push(
      'Not in the repo, so not shown: the topic plan, claims list and playtest reports. Ask the clinical lead where they are kept.',
    );
  if (stage !== null) out.push('', stageText(guide, stage));
  return out.join('\n');
}

/** Every topic, one line each, for `pnpm topic` with no name. */
export function topicsList(content: Content, problems: Problem[]): string {
  const names = [...new Set(content.cases.filter((c) => !c.isExample).map((c) => c.topic))].sort();
  const rows = [['Topic', 'Cases', 'Status', 'Pathway']];
  for (const name of names) {
    const t = topicOf(content, problems, name);
    const count = (s: string) => t.cases.filter((c) => statusOf(c) === s).length;
    const status = ['draft', 'review', 'published']
      .map((s) => count(s) && `${count(s)} ${s}`)
      .filter(Boolean)
      .join(', ');
    const pathway = t.pathways.map((p) => `${p.course}/${p.topic} (${p.meta?.status ?? '?'})`).join(', ') || 'none';
    rows.push([name, String(t.cases.length), status, pathway]);
  }
  return [
    ...table(rows),
    '',
    'pnpm topic <name>: where that topic is up to, and its next stage. A new name starts at stage 1.',
    `pnpm topic --stage <n>: one stage of ${GUIDE}.`,
  ].join('\n');
}

export const isTopicName = (name: string) => SLUG.test(name);
