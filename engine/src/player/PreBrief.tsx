/**
 * Before an intense case (`prebrief:` in case.yaml): what is in it, how it can end, and that there is no countdown. It
 * takes the story's place, so nobody meets the story by surprise.
 */
import { ArrowRight } from 'lucide-preact';
import type { Prebrief } from '../manifest.ts';
import { BASE, framed } from '../route.ts';
import type { RewindMode } from './game.ts';
import { PREBRIEF_HEADING, prebriefAnswers } from './prebrief.ts';

export function PreBrief({ prebrief, rewind, onStart }: { prebrief: Prebrief; rewind: RewindMode; onStart: () => void }) {
  return (
    <section class="prebrief" aria-labelledby="prebrief-heading">
      <p class="prebrief__role">{prebrief.role}</p>
      <h2 id="prebrief-heading" class="prebrief__heading">
        {PREBRIEF_HEADING}
      </h2>
      <dl class="prebrief__answers">
        {prebriefAnswers(prebrief, rewind).map(([question, answer]) => (
          <div key={question}>
            <dt>{question}</dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
      <p class="actions">
        <button type="button" class="button" onClick={onStart}>
          I’m ready
          <ArrowRight size={16} aria-hidden="true" />
        </button>
        {!framed && (
          <a class="button button--quiet" href={BASE}>
            Not today
          </a>
        )}
      </p>
    </section>
  );
}
