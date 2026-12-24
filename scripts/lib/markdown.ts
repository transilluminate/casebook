/**
 * Authored Markdown (asides, text reports) as HTML. Raw HTML is escaped, so content can't inject markup, and an image
 * is left as a link: it would load from another site, and learners' browsers never contact one. Images come from
 * content/media/ (# image:), with their licence and credit.
 */
import { micromark } from 'micromark';

export const authoredHtml = (markdown: string): string =>
  micromark(markdown, { extensions: [{ disable: { null: ['labelStartImage'] } }] });
