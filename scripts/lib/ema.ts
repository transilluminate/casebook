/**
 * The European Medicines Agency's website data (https://www.ema.europa.eu/en/about-us/about-website/download-website-data-json-data-format):
 * every centrally authorised medicine and every EPAR document, as JSON, updated twice a day. Its robots.txt allows
 * the reports. No doses in it: it says where each medicine's product information (its SmPC) is and when that last
 * changed, so `pnpm ema` finds the PDF and `pnpm ema --recheck` finds checks made before a change. Medicines
 * licensed nationally (aspirin, warfarin) aren't here: their SmPCs are on the eMC.
 *
 * The EMA allows reuse with acknowledgement, but the product information is the marketing authorisation holder's
 * text: check against it and cite where; never copy it (content/formulary/README.md).
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Blocked, politeFetch } from './polite-fetch.ts';

export const EMA_JSON = {
  medicines: 'https://www.ema.europa.eu/en/documents/report/medicines-output-medicines_json-report_en.json',
  documents: 'https://www.ema.europa.eu/en/documents/report/documents-output-epar_documents_json-report_en.json',
};

/** Where the downloaded indexes are kept (gitignored), and how long before they are fetched again. */
export const EMA_DIR = '.sources/www.ema.europa.eu/json/';
const STALE_AFTER_HOURS = 12;

/** One medicine, as the EMA's JSON gives it (the fields used here). */
export interface EmaMedicine {
  category: string;
  name_of_medicine: string;
  ema_product_number: string;
  medicine_status: string;
  international_non_proprietary_name_common_name: string;
  active_substance: string;
  generic: string;
  marketing_authorisation_developer_applicant_holder: string;
  revision_number: string | number | null;
  last_updated_date: string;
  medicine_url: string;
}

/** One EPAR document. Dates are ISO ("2026-04-10T16:18:00Z"). */
export interface EmaDocument {
  name: string;
  medicine_name?: string;
  ema_product_number?: string;
  type: string;
  last_updated_date: string;
  document_url: string;
}

export interface EmaIndex {
  medicines: EmaMedicine[];
  documents: EmaDocument[];
  /** When the EMA made them. */
  timestamp: string;
}

/** Authorised human medicines whose name, INN or active substance has every word given; originators first. */
export function findMedicines(index: EmaIndex, words: string): EmaMedicine[] {
  const want = words.toLowerCase().split(/\s+/).filter(Boolean);
  return index.medicines
    .filter((m) => m.category === 'Human' && m.medicine_status === 'Authorised')
    .filter((m) => {
      const hay = [m.name_of_medicine, m.international_non_proprietary_name_common_name, m.active_substance]
        .join(' ')
        .toLowerCase();
      return want.every((w) => hay.includes(w));
    })
    .sort(
      (a, b) => Number(a.generic === 'Yes') - Number(b.generic === 'Yes') || a.name_of_medicine.localeCompare(b.name_of_medicine),
    );
}

/** A medicine's product information (its SmPC, labelling and leaflet, in one PDF) and its tracked changes, if any. */
export function productInformation(index: EmaIndex, m: EmaMedicine) {
  const docs = index.documents.filter((d) => d.ema_product_number === m.ema_product_number);
  return {
    pdf: docs.find((d) => d.type === 'product-information'),
    changes: docs.find((d) => d.type === 'product-information-tracked-changes'),
  };
}

export interface Check {
  /** Where it is cited: a formulary file and regimen. */
  where: string;
  title: string;
  url: string;
  checked: string | null;
}

/**
 * Checks against EMA pages whose product information has changed since: cited by the PDF's address, or by the
 * medicine's page. Each with the date it changed, and the tracked-changes document that shows what did.
 */
export function staleChecks(index: EmaIndex, checks: Check[]) {
  const out: { check: Check; changed: string; changes?: string | undefined; reason: string }[] = [];
  for (const c of checks) {
    const url = c.url.replace(/[#?].*$/, '').replace(/\/$/, '');
    const byPage = index.medicines.find((m) => m.medicine_url.replace(/\/$/, '') === url);
    const pdf = index.documents.find((d) => d.document_url === url) ?? (byPage && productInformation(index, byPage).pdf);
    if (!pdf) {
      out.push({ check: c, changed: '', reason: 'not found in the EMA index: is the address still right?' });
      continue;
    }
    const changed = pdf.last_updated_date.slice(0, 10);
    const changes = index.documents.find(
      (d) => d.ema_product_number === pdf.ema_product_number && d.type === 'product-information-tracked-changes',
    )?.document_url;
    if (!c.checked) out.push({ check: c, changed, changes, reason: 'never checked' });
    else if (changed > c.checked) out.push({ check: c, changed, changes, reason: `changed on ${changed}, after ${c.checked}` });
  }
  return out;
}

/**
 * The SmPCs in a product information PDF, as `pdftotext -layout` text (pages end with a form feed): one per strength
 * or form, in Annex I (Annex II on is conditions, labelling and the leaflet). Each with its product's name and the
 * PDF page (from 1) on which each section asked for starts.
 */
export function smpcs(text: string, sections: string[]): { name: string; page: number; sections: Record<string, number> }[] {
  const out: { name: string; page: number; sections: Record<string, number> }[] = [];
  const heading = (section: string) => new RegExp(`^\\s*${section.replace('.', '\\.')}\\.?\\s+[A-Z]`);
  const pages = text.split('\f');
  for (const [i, page] of pages.entries()) {
    const lines = page.split('\n');
    if (lines.some((l) => /^\s*ANNEX II\s*$/.test(l))) break;
    lines.forEach((line, j) => {
      if (/^\s*1\.\s+NAME OF THE MEDICINAL PRODUCT/.test(line)) {
        const name =
          lines
            .slice(j + 1)
            .find((l) => l.trim())
            ?.trim() ?? '?';
        out.push({ name, page: i + 1, sections: {} });
      }
      const smpc = out.at(-1);
      for (const section of sections) {
        if (smpc && smpc.sections[section] === undefined && heading(section).test(line)) smpc.sections[section] = i + 1;
      }
    });
  }
  return out;
}

/** The EMA's indexes, downloaded at most every 12 hours (they change twice a day). */
export async function loadEmaIndex(root: string, { refresh = false } = {}): Promise<EmaIndex> {
  const get = async (name: keyof typeof EMA_JSON) => {
    const file = join(root, EMA_DIR, `${name}.json`);
    const fresh = existsSync(file) && Date.now() - statSync(file).mtimeMs < STALE_AFTER_HOURS * 3600_000;
    if (!fresh || refresh) {
      const res = await politeFetch(root, new URL(EMA_JSON[name]));
      if (!res.ok) throw new Blocked(`HTTP ${res.status} for ${EMA_JSON[name]}`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, await res.text());
    }
    return JSON.parse(readFileSync(file, 'utf8')) as { meta: { timestamp: string }; data: unknown[] };
  };
  const medicines = await get('medicines');
  const documents = await get('documents');
  return {
    medicines: medicines.data as EmaMedicine[],
    documents: documents.data as EmaDocument[],
    timestamp: medicines.meta.timestamp,
  };
}
