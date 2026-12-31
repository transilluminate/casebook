/**
 * Where Casebook's data comes from, and the licence each is used under, linked from every page's footer: dm+d's
 * attribution is here (the Open Government Licence allows linking to it); every ECG and image is credited under itself
 * too, as their licences ask. A test
 * keeps the images section in step with the sources pnpm check allows (scripts/lib/media.ts).
 */
import type { ComponentChildren } from 'preact';
import { NICE_GUIDANCE } from './nice.ts';
import { Page } from './Page.tsx';

export function Sources() {
  return (
    <Page title="Sources and licences">
      <p>
        Casebook uses other people's data only where its licence allows, and credits it here, linked from every page. Every ECG
        and image is credited under itself too.
      </p>
      <h2>Doses and indications</h2>
      <p>
        Doses and indications are the generally accepted practice, in our own words, each checked against two or more sources from
        different publishers (the BNF, SmPCs, NICE, trust guidelines), or against our clinical lead's practice where little is
        published, such as an off-label use. Each case lists its references. Not clinical guidance: check the BNF and local
        guidance before prescribing.
      </p>
      <h2 id="bnf">Why there’s no link to the BNF</h2>
      <p>Check the BNF as you normally would. Casebook names it as a source, but doesn’t link to it or copy from it.</p>
      <p>
        In December 2026 we asked Pharmaceutical Press, which publishes the BNF, whether another of our projects could link to BNF
        pages. They told us that the BNF’s licence gives no permission to link to it, whether from inside the NHS or outside, so
        linking needs a licence of its own. That normally costs £15,450 a year, before any NHS discount. We don’t have one, so
        we’ve taken the links out of Casebook too.
      </p>
      <p>
        For comparison: the BNF website’s <code>robots.txt</code> file names a sitemap. A sitemap is how a website tells search
        engines which of its pages to list, so that search results can link to them. The BNF’s lists each medicine’s own page
        (checked 27 December 2026).
      </p>
      <h2>NICE guidance</h2>
      <p>
        Cases draw on these NICE guidelines, and link to them, under the{' '}
        <External href="https://www.nice.org.uk/reusing-our-content/nice-uk-open-content-licence">
          NICE UK Open Content Licence
        </External>
        . They follow the guidance as it was when each case was written: check NICE for changes.
      </p>
      <ul>
        {NICE_GUIDANCE.map(({ id, year, title }) => (
          <li key={id}>
            © NICE {year} {title}. Available from{' '}
            <External href={`https://www.nice.org.uk/guidance/${id}`}>{`https://www.nice.org.uk/guidance/${id}`}</External> All
            rights reserved. Subject to notice of rights.
          </li>
        ))}
      </ul>
      <p>
        NICE guidance is prepared for the National Health Service in England. All NICE guidance is subject to regular review and
        may be updated or withdrawn. NICE accepts no responsibility for the use of its content in this product.
      </p>
      <p>
        Cases also link to NICE Clinical Knowledge Summaries, which aren’t under that licence. They are the copyright of Clarity
        Informatics Limited (trading as Agilio Software Primary Care).
      </p>
      <h2>Medicine names</h2>
      <p>
        Medicine names from the NHS Dictionary of Medicines and Devices (dm+d). Contains public sector information licensed under
        the{' '}
        <External href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">
          Open Government Licence v3.0
        </External>
        .
      </p>
      <h2>Condition codes</h2>
      <p>
        The formulary gives the nearest ICD-11 codes to its indications, with WHO’s own titles: International Classification of
        Diseases, Eleventh Revision (ICD-11), World Health Organization (WHO) 2019{' '}
        <External href="https://icd.who.int/browse11">https://icd.who.int/browse11</External>. Licensed under the{' '}
        <External href="https://creativecommons.org/licenses/by-nd/3.0/igo/">
          Creative Commons Attribution-NoDerivatives 3.0 IGO licence (CC BY-ND 3.0 IGO)
        </External>
        . The indications themselves are in our own words, not WHO’s.
      </p>
      <h2>ECGs</h2>
      <p>
        ECGs are drawn from real recordings in <External href="https://physionet.org/content/ptb-xl/1.0.3/">PTB-XL</External>{' '}
        (Wagner P, Strodthoff N, Bousseljot R, Samek W, Schaeffter T), with measurements from PTB-XL+ (Strodthoff N, Mehari T,
        Nagel C, et al.), both on PhysioNet under{' '}
        <External href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</External>. Each ECG names its record. One traced
        from an ECG printed in an open paper says so, and names the paper.
      </p>
      <p>
        Arrest rhythms on the bedside monitor are real recordings too, from the{' '}
        <External href="https://physionet.org/content/vfdb/1.0.0/">MIT-BIH Malignant Ventricular Ectopy Database</External>{' '}
        (Greenwald SD) and the{' '}
        <External href="https://physionet.org/content/cudb/1.0.0/">CU Ventricular Tachyarrhythmia Database</External> (Nolle FM,
        Badura FK, Catlett JM, Bowser RW, Sketch MH), both on PhysioNet under{' '}
        <External href="https://opendatacommons.org/licenses/by/1-0/">ODC-By 1.0</External>. The pulse and carbon dioxide traces
        beside them are drawn. Two rhythms of a high potassium are traced from ECGs printed in open case reports, by{' '}
        <External href="https://doi.org/10.5811/cpcem.2019.5.43118">Diribe N and Le J</External> (CC BY 4.0) and by{' '}
        <External href="https://doi.org/10.1186/1757-1626-1-232">Jayawardena S and colleagues</External> (CC BY 2.0). One, of an
        ECG settling after treatment, is drawn, and says so beneath it.
      </p>
      <h2>Images and clips</h2>
      <p>
        Images and clips come only from sources whose licences allow teaching use and marking up. None carries a NoDerivatives
        licence, since the marks drawn over an image adapt it. Each is credited beneath it, with its licence.
      </p>
      <ul>
        <li>
          <External href="https://radiopaedia.org/licence">Radiopaedia</External>: CC BY-NC-SA 3.0, with the case it comes from.
        </li>
        <li>Wikimedia Commons: CC0 1.0, CC BY 2.0, CC BY 3.0, CC BY 4.0, CC BY-SA 3.0 or CC BY-SA 4.0, as each image gives.</li>
        <li>
          <External href="https://nccommons.org">NC Commons</External>: any of those, or CC BY-NC-SA 3.0, CC BY-NC-SA 4.0 or CC
          BY-NC 4.0, as each image gives.
        </li>
        <li>
          <External href="https://www.thepocusatlas.com">The POCUS Atlas</External>, for ultrasound clips: CC BY-NC 4.0, with
          whoever contributed each.
        </li>
        <li>ECGs printed in open case reports: CC BY 2.0 or CC BY 4.0, with the report, by its DOI.</li>
        <li>Drawn for Casebook: MIT, as the code.</li>
      </ul>
      <h2>Patients and staff</h2>
      <p>Every patient, record, result and member of staff is fictional.</p>
    </Page>
  );
}

/** A link that opens in a new tab, and says so to a screen reader. */
function External({ href, children }: { href: string; children: ComponentChildren }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span class="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
