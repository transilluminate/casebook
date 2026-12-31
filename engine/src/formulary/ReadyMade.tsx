/** A ready-made prescription learners are offered, judged as a learner's would be: some are wrong on purpose. */
import type { FormularyRegimen } from '../manifest.ts';
import { findings, judge, parseOrder, type Verdict } from '../player/prescribing/dosing.ts';
import type { Someone } from './someone.ts';

const SAYS: Record<Verdict, string> = {
  right: 'Right',
  avoid: 'To be avoided',
  over: 'Too much',
  under: 'Too little',
  'too-fast': 'Too fast',
  'too-slow': 'Too slow',
  'wrong-fluid': 'Wrong fluid',
  'wrong-unit': 'Wrong unit',
  'wrong-route': 'Wrong route',
  'other-indication': 'For something else',
  'too-short': 'Too short',
  'too-long': 'Too long',
};

interface Props {
  order: FormularyRegimen['ready_made'][number];
  regimen: FormularyRegimen;
  products: string[];
  someone: Someone;
  onlyWrong?: boolean;
}

/** With the product, where it is for one only. `onlyWrong`: say nothing of one that is right, where no patient is being tried and right is the rule. */
export function ReadyMade(props: Props) {
  return (
    <>
      <Judged {...props} />
      {props.order.product && <span class="regimen__hint">{props.order.product}</span>}
    </>
  );
}

function Judged({ order, regimen, products, someone, onlyWrong = false }: Props) {
  if (order.open)
    return (
      <>
        {order.text} <span class="regimen__hint">The learner works out how fast.</span>
      </>
    );
  const product = order.product ?? products[0]!;
  const parsed = parseOrder(order.text);
  // Never: pnpm check reads every ready-made with the same parser.
  if (typeof parsed === 'string') return <>{order.text}</>;
  const { verdict } = judge(regimen, parsed, someone, undefined, product);
  if (verdict === 'right')
    return (
      <>
        {order.text} {!onlyWrong && <strong class="verdict">{SAYS.right}</strong>}
      </>
    );
  return (
    <>
      {order.text}{' '}
      <strong class="verdict verdict--wrong">
        {onlyWrong ? `Wrong on purpose: ${SAYS[verdict].toLowerCase()}` : SAYS[verdict]}
      </strong>
      {findings(regimen, parsed, someone, undefined, product).map((f) => (
        <span key={f.why} class="regimen__hint">
          {f.why}
        </span>
      ))}
    </>
  );
}
