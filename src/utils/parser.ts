import type { Card, ParseImportResult, ParsedLineItem } from '../types/vocab';

export type DelimiterOption = 'auto' | 'tab' | 'dash' | 'colon' | 'semicolon' | 'custom';

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Extracts optional IPA phonetic (/.../) and Part-of-Speech tags
 * such as "(v)", "v.", "v)", "n., v.", "(adj)", etc. from a raw definition.
 */
export function extractDefinitionMetadata(rawDefinition: string): {
  partOfSpeech?: string;
  phonetic?: string;
  cleanMeaning: string;
} {
  let working = rawDefinition.trim();
  let partOfSpeech: string | undefined;
  let phonetic: string | undefined;

  const leadingPosRegex =
    /^\s*(?:\(\s*([a-zA-Z.,/\s]{1,12})\s*\)|([a-zA-Z]{1,4}(?:\.,?\s*[a-zA-Z]{1,4})*)\s*[.)])\s+/;
  const leadingMatch = working.match(leadingPosRegex);
  if (leadingMatch) {
    const candidate = (leadingMatch[1] || leadingMatch[2] || '').trim();
    if (/^(?:n|v|adj|adv|prep|conj|pron|det|int|phr)(?:[.,/\s]+(?:n|v|adj|adv|prep|conj))*\.?$/i.test(candidate)) {
      partOfSpeech = candidate.replace(/[.)]+$/, '').trim();
      working = working.slice(leadingMatch[0].length).trim();
    }
  }

  const trailingPosRegex = /\s*\(\s*(n|v|adj|adv|prep|conj|n\.?,?\s*v\.?)\s*\)\s*$/i;
  const trailingMatch = working.match(trailingPosRegex);
  if (trailingMatch) {
    if (!partOfSpeech) {
      partOfSpeech = trailingMatch[1].trim();
    }
    working = working.slice(0, working.length - trailingMatch[0].length).trim();
  }

  const phoneticRegex = /\/[^/\n]{2,40}\//;
  const phoneticMatch = working.match(phoneticRegex);
  if (phoneticMatch) {
    phonetic = phoneticMatch[0].trim();
    working = (
      working.slice(0, phoneticMatch.index) +
      ' ' +
      working.slice((phoneticMatch.index ?? 0) + phoneticMatch[0].length)
    )
      .replace(/\s+/g, ' ')
      .trim();
  }

  return {
    partOfSpeech,
    phonetic,
    cleanMeaning: working || rawDefinition.trim(),
  };
}

function splitLine(
  line: string,
  delimiterMode: DelimiterOption,
  customDelimiter?: string
): [string, string, string?] | null {
  const splitTabColumns = (): [string, string, string?] | null => {
    const cols = line.split(/\t+/).map((s) => s.trim()).filter(Boolean);
    if (cols.length < 2) return null;
    if (cols.length >= 3) {
      return [cols[0], cols[1], cols.slice(2).join(' ')];
    }
    return [cols[0], cols[1]];
  };

  const splitBy = (sep: string | RegExp): [string, string, string?] | null => {
    if (typeof sep === 'string') {
      const idx = line.indexOf(sep);
      if (idx === -1) return null;
      return [line.slice(0, idx).trim(), line.slice(idx + sep.length).trim()];
    }
    const match = sep.exec(line);
    if (!match || match.index === undefined) return null;
    return [line.slice(0, match.index).trim(), line.slice(match.index + match[0].length).trim()];
  };

  if (delimiterMode === 'tab') return splitTabColumns();
  if (delimiterMode === 'dash') return splitBy(/\s+[-–—]\s+/);
  if (delimiterMode === 'colon') return splitBy(/\s*:\s*/);
  if (delimiterMode === 'semicolon') return splitBy(/\s*;\s*/);
  if (delimiterMode === 'custom' && customDelimiter) return splitBy(customDelimiter);

  if (line.includes('\t')) return splitTabColumns();
  const dashSplit = splitBy(/\s+[-–—]\s+/);
  if (dashSplit) return dashSplit;
  const multiSpaceSplit = splitBy(/\s{2,}/);
  if (multiSpaceSplit) return multiSpaceSplit;
  const colonSplit = splitBy(/\s*:\s*/);
  if (colonSplit) return colonSplit;

  return null;
}

export function parseImportText(
  rawText: string,
  delimiterMode: DelimiterOption = 'auto',
  customDelimiter?: string
): ParseImportResult {
  const lines = rawText.split(/\r?\n/);
  const validItems: ParsedLineItem[] = [];
  const invalidLines: { lineNumber: number; rawLine: string; reason: string }[] = [];

  lines.forEach((raw, index) => {
    const lineNumber = index + 1;
    const trimmed = raw.trim();
    if (!trimmed) return;

    const parts = splitLine(trimmed, delimiterMode, customDelimiter);
    if (!parts) {
      invalidLines.push({
        lineNumber,
        rawLine: trimmed,
        reason: 'Không tìm thấy ký tự phân tách (Tab, " - ", hoặc ":") giữa từ và nghĩa',
      });
      return;
    }

    const [term, definition, example] = parts;
    if (!term || !definition) {
      invalidLines.push({
        lineNumber,
        rawLine: trimmed,
        reason: !term ? 'Thiếu từ tiếng Anh' : 'Thiếu phần nghĩa',
      });
      return;
    }

    const meta = extractDefinitionMetadata(definition);
    validItems.push({
      lineNumber,
      rawLine: trimmed,
      term,
      definition,
      partOfSpeech: meta.partOfSpeech,
      phonetic: meta.phonetic,
      cleanMeaning: meta.cleanMeaning,
      example,
    });
  });

  return { validItems, invalidLines };
}

export function parsedItemToCard(item: ParsedLineItem): Card {
  return {
    id: createId('card'),
    term: item.term,
    definition: item.definition,
    partOfSpeech: item.partOfSpeech,
    phonetic: item.phonetic,
    cleanMeaning: item.cleanMeaning,
    example: item.example,
    starred: false,
    correctCount: 0,
    wrongCount: 0,
    masteryLevel: 0,
  };
}

export function exportCardsToTabText(cards: Card[]): string {
  return cards
    .map((card) =>
      card.example
        ? `${card.term}\t${card.definition}\t${card.example}`
        : `${card.term}\t${card.definition}`
    )
    .join('\n');
}
