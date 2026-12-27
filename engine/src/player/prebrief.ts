/**
 * What a learner is told before a case that can end badly. Any that can gets one line, under its title. An intense one
 * (an emergency, or a death) gets a page first, as questions and answers: the case's own answers (prebrief: in
 * case.yaml), then what is true of every case, written once here so it stays true. The player and pnpm play both use it.
 */
import type { Prebrief } from '../manifest.ts';
import type { RewindMode } from './game.ts';

export const PREBRIEF_HEADING = 'Before you start';

const GO_BACK: Record<RewindMode, string> = {
  end: ' Once you reach an ending, you can also go back to any choice and try another way.',
  anytime: ' You can also go back to any choice and try another way.',
  off: '',
};

/** For a case with a harm ending and no page of its own. The same words in each, so they give nothing away. */
export const endsBadlyLine = (rewind: RewindMode) =>
  `This can end badly for a patient. How it ends depends on what you choose${rewind === 'end' ? ', and at the end you can go back and choose again' : rewind === 'anytime' ? ', and you can go back and choose again' : ''}.`;

export function prebriefAnswers(b: Prebrief, rewind: RewindMode): [question: string, answer: string][] {
  return [
    ['What’s in it?', b.contains],
    ['Can it end badly?', b.badly],
    ['Does that happen whatever I do?', b.decided],
    [
      'Am I against the clock?',
      `No. The clock belongs to the story, and only moves when you choose something. Read, think and write prescriptions for as long as you like: nothing gets worse while you do. Allow about ${b.minutes} minutes.`,
    ],
    ['Can I stop, or start again?', `Yes, at any point. Close the page to stop. Start again is in Settings.${GO_BACK[rewind]}`],
    ['Is anyone marking me?', 'No. There’s no score, and what you choose isn’t sent to anyone.'],
    [
      'What if it stays with me?',
      'Talk to someone you trust: a colleague, your tutor or a friend. You can also ring Samaritans on 116 123, free, day or night.',
    ],
  ];
}
