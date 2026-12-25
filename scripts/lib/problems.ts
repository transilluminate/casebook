/** A validator finding. Every problem says how to fix it and, where useful, which example to copy. */
export interface Problem {
  level: 'error' | 'warning';
  code: string;
  /** Repo-relative path. */
  file: string;
  line?: number | undefined;
  message: string;
  fix: string;
  example?: string;
}

export const EXAMPLES = {
  case: 'content/_examples/case/',
  primer: 'content/_examples/primer/',
  practice: 'content/_examples/practice/',
  pathway: 'content/_examples/pathway.yaml',
  aside: 'content/_examples/aside.md',
  pearl: 'content/_examples/pearl.yaml',
  refs: 'content/refs/',
  ranges: 'content/ranges.yaml',
  conditions: 'content/conditions.yaml',
  findings: 'content/findings.yaml',
  differential: 'content/cases/chest-pain/3175-chest-pain-this-morning/case.yaml',
  cast: 'content/cast.yaml',
  report: 'content/_examples/case/reports/',
  prescription: 'content/_examples/case/prescriptions/',
  medicine: 'content/formulary/medicines/paracetamol.yaml',
  orderPad: 'content/cases/pain-relief/7724-paracetamol-order/prescriptions/pain.yaml',
  chart: 'content/cases/discharge/5498-going-home/prescriptions/chart.yaml',
  list: 'content/cases/showcase/6066-show-list/sources/jobs.yaml',
  bedside: 'content/cases/showcase/4138-show-bedside/case.yaml',
  media: 'content/media/head/ct-subdural-phantom/media.yaml',
  visual: 'content/visuals/',
  ids: 'content/ids.yaml',
  tags: 'engine/src/tags.ts',
} as const;

export class Problems {
  readonly list: Problem[] = [];
  error(p: Omit<Problem, 'level'>) {
    this.list.push({ level: 'error', ...p });
  }
  warn(p: Omit<Problem, 'level'>) {
    this.list.push({ level: 'warning', ...p });
  }
  get errors() {
    return this.list.filter((p) => p.level === 'error');
  }
  get warnings() {
    return this.list.filter((p) => p.level === 'warning');
  }
}

export function formatProblem(p: Problem, color = false): string {
  const c = (code: string, s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const where = p.line ? `${p.file}:${p.line}` : p.file;
  const label = p.level === 'error' ? c('31;1', 'error') : c('33;1', 'warning');
  const lines = [`${label} ${c('1', where)} ${c('2', `[${p.code}]`)}`, `  ${p.message}`, `  ${c('36', 'fix:')} ${p.fix}`];
  if (p.example) lines.push(`  ${c('36', 'see:')} ${p.example}`);
  return lines.join('\n');
}
