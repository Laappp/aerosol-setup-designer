// The calculation notes are the README's own sections, so the app and the README always say the same.
import readme from '../../README.md?raw';
import { parseMarkdown, sections, type Block } from './markdown';

/** The README sections the app shows in "How the results are calculated". */
export const METHOD_SECTIONS = ['How the results are calculated', 'Limits and open points', 'Literature behind the formulas'];

export const methodBlocks = (): Block[] => parseMarkdown(sections(readme, METHOD_SECTIONS));

/** Parts of the notes that the calculated values point to, by the id of their README heading. */
export const METHOD = {
  flows: 'flows',
  velocity: 'velocity-volume-and-residence-time',
  reynolds: 'reynolds-number',
  dilution: 'dilution-and-expected-concentrations',
  time: 'time-from-the-inlet',
  penetration: 'penetration-of-a-tube-and-at-an-instrument',
  pressure: 'pressure',
} as const;

export type MethodSection = (typeof METHOD)[keyof typeof METHOD];
