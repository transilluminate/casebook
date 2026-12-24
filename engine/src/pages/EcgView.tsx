/**
 * Drafts only: one ECG as a case shows it, every layer of marks on, for checking marks by eye (pnpm ecg --png).
 * ?media=<id> is an ECG brought into Casebook (content/media/); ?record=<n> is a PTB-XL record as it comes, no marks.
 * ?tier=core draws the rhythm strip; otherwise the 12-lead.
 */
import { useEffect, useState } from 'preact/hooks';
import type { CaseEcg } from '../manifest.ts';
import { EcgSlip } from '../player/ecg/EcgSlip.tsx';
import { getJson } from '../route.ts';
import type { Tier } from '../tags.ts';

export function EcgView() {
  const q = new URLSearchParams(location.search);
  const media = q.get('media');
  const record = q.get('record');
  const tier: Tier = q.get('tier') === 'core' ? 'core' : 'advanced';
  const [ecg, setEcg] = useState<CaseEcg | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (record) {
      setEcg({
        title: `PTB-XL record ${record}`,
        alt: '',
        src: `__ecg/record/${record}.json`,
        seconds: 10,
        credit: { parts: [{ text: 'PTB-XL' }], licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/' },
        layers: [],
      });
    } else if (media) {
      getJson<CaseEcg>(`__ecg/media/${media}.json`).then(setEcg, (e: Error) => setProblem(e.message));
    } else setProblem('Give ?media=<id> or ?record=<PTB-XL number>.');
  }, [media, record]);
  if (problem) return <p>{problem}</p>;
  return ecg ? <EcgSlip ecg={ecg} tier={tier} marksOn /> : <p>Loading…</p>;
}
