import { normalizeVoiceName } from '@tallywise/domain';

export type VoiceSubject = { id: string; name: string };

export function selectVoiceTranscript(results: readonly { transcript: string }[]): string {
  return results.find(({ transcript }) => transcript.trim())?.transcript.trim() ?? '';
}

export type VoiceDraftRow = {
  id: string;
  spokenName: string;
  subjectId: string | null;
  value: number | null;
  issue: 'unknown_name' | 'ambiguous_name' | 'invalid_value' | 'repeated_name' | null;
  selected: boolean;
};

function resolveVoiceName(
  spokenName: string,
  subjects: VoiceSubject[],
  nicknames: Record<string, string>,
) {
  const key = normalizeVoiceName(spokenName);
  const currentSubjectIds = new Set(subjects.map(({ id }) => id));
  const aliasIds = Object.entries(nicknames)
    .filter(
      ([alias, subjectId]) => normalizeVoiceName(alias) === key && currentSubjectIds.has(subjectId),
    )
    .map(([, subjectId]) => subjectId);
  const nameIds = subjects
    .filter((subject) => normalizeVoiceName(subject.name) === key)
    .map(({ id }) => id);
  const exactIds = [...new Set([...aliasIds, ...nameIds])];
  const ids =
    exactIds.length > 0
      ? exactIds
      : [...new Set(fuzzyVoiceNameSubjectIds(key, subjects, nicknames, currentSubjectIds))];
  return {
    subjectId: ids.length === 1 ? ids[0]! : null,
    issue:
      ids.length === 0
        ? ('unknown_name' as const)
        : ids.length > 1
          ? ('ambiguous_name' as const)
          : null,
  };
}

function editDistanceAtMostOne(left: string, right: string) {
  if (Math.abs(left.length - right.length) > 1) return false;
  let leftIndex = 0;
  let rightIndex = 0;
  let edits = 0;
  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      leftIndex++;
      rightIndex++;
      continue;
    }
    if (++edits > 1) return false;
    if (left.length > right.length) leftIndex++;
    else if (right.length > left.length) rightIndex++;
    else {
      leftIndex++;
      rightIndex++;
    }
  }
  return edits + Number(leftIndex < left.length || rightIndex < right.length) <= 1;
}

function fuzzyVoiceNameSubjectIds(
  key: string,
  subjects: VoiceSubject[],
  nicknames: Record<string, string>,
  currentSubjectIds: Set<string>,
) {
  if (key.length < 5) return [];
  const candidates = [
    ...subjects.map(({ id, name }) => ({ id, name })),
    ...Object.entries(nicknames)
      .filter(([, subjectId]) => currentSubjectIds.has(subjectId))
      .map(([name, id]) => ({ id, name })),
  ];
  return candidates
    .filter(({ name }) => {
      const candidate = normalizeVoiceName(name);
      return candidate.length >= 5 && editDistanceAtMostOne(key, candidate);
    })
    .map(({ id }) => id);
}

function flagRepeatedMentions(rows: VoiceDraftRow[]) {
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.subjectId && seen.has(row.subjectId) && row.issue === null) row.issue = 'repeated_name';
    if (row.subjectId) seen.add(row.subjectId);
  }
  return rows;
}

export function validateModelRows(
  output: unknown,
  subjects: VoiceSubject[],
  nicknames: Record<string, string> = {},
): VoiceDraftRow[] {
  if (
    !output ||
    typeof output !== 'object' ||
    !('entries' in output) ||
    !Array.isArray(output.entries)
  )
    throw new Error('The on-device interpreter returned an invalid response. Try recording again.');
  if (output.entries.length > 30) throw new Error('The interpreted batch has too many score rows.');
  const rows = output.entries.map((entry: unknown, index: number) => {
    if (!entry || typeof entry !== 'object' || !('spokenName' in entry) || !('value' in entry))
      throw new Error('The on-device interpreter returned a malformed score row. Try again.');
    const spokenName = entry.spokenName;
    const rawValue = entry.value;
    if (typeof spokenName !== 'string' || !spokenName.trim() || spokenName.length > 80)
      throw new Error('The on-device interpreter returned a malformed player or team name.');
    const value = typeof rawValue === 'number' ? rawValue : Number.NaN;
    const validValue = Number.isSafeInteger(value);
    const match = resolveVoiceName(spokenName, subjects, nicknames);
    const issue: VoiceDraftRow['issue'] = !validValue ? 'invalid_value' : match.issue;
    return {
      id: `voice-${index + 1}`,
      spokenName: spokenName.trim(),
      subjectId: match.subjectId,
      value: validValue ? value : null,
      issue,
      selected: true,
    };
  });
  return flagRepeatedMentions(rows);
}

export function decodeVoiceModelRows(
  result: {
    text: string;
    content?: string;
    stopped_limit?: number | boolean;
    context_full?: boolean;
  },
  subjects: VoiceSubject[],
  nicknames: Record<string, string> = {},
): VoiceDraftRow[] {
  // Qwen can produce a ChatML role marker even when the native content parser fails.
  const rawContent = result.text
    .trim()
    .replace(/^<\|im_start\|>assistant\r?\n/, '')
    .replace(/<\|im_end\|>$/, '');
  for (const candidate of [result.content, rawContent]) {
    if (!candidate?.trim()) continue;
    let output: unknown;
    try {
      output = JSON.parse(candidate);
    } catch {
      continue;
    }
    return validateModelRows(output, subjects, nicknames);
  }
  if (result.stopped_limit || result.context_full) {
    throw new Error('The model output was cut off. Try speaking fewer scores at a time.');
  }
  throw new Error('The model returned unreadable score data. Try recording again.');
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parseValue(text: string) {
  const match =
    /(?:(negative|minus|lost|down\s+by)\s+)?(-?\d+(?:\.\d+)?)(?![\d.])(?:\s+points?)?/i.exec(text);
  if (!match) return null;
  const raw = Number(match[2]);
  if (!Number.isSafeInteger(raw)) return null;
  return /^(negative|minus|lost|down\s+by)$/i.test(match[1] ?? '') ? -Math.abs(raw) : raw;
}

export function interpretVoiceTranscript(
  transcript: string,
  subjects: VoiceSubject[],
  nicknames: Record<string, string> = {},
): VoiceDraftRow[] {
  const normalizedSubjects = subjects.map((subject) => ({
    ...subject,
    normalized: normalizeVoiceName(subject.name),
  }));
  const subjectIds = new Set(subjects.map(({ id }) => id));
  const patterns = normalizedSubjects
    .flatMap((subject) => [
      { name: subject.name, normalized: subject.normalized, id: subject.id },
      ...Object.entries(nicknames)
        .filter(([, subjectId]) => subjectIds.has(subjectId))
        .map(([nickname, subjectId]) => [normalizeVoiceName(nickname), subjectId] as const)
        .filter(([, id]) => id === subject.id)
        .map(([name]) => ({ name, normalized: name, id: subject.id })),
    ])
    .sort((a, b) => b.normalized.length - a.normalized.length);

  const matches: Array<{ start: number; end: number; row: VoiceDraftRow }> = [];
  const consumed: Array<[number, number]> = [];
  const add = (
    start: number,
    end: number,
    spokenName: string,
    subjectId: string | null,
    value: number | null,
    issue: VoiceDraftRow['issue'] = null,
  ) => {
    if (consumed.some(([left, right]) => start < right && end > left)) return;
    consumed.push([start, end]);
    matches.push({
      start,
      end,
      row: {
        id: `voice-${matches.length + 1}`,
        spokenName,
        subjectId,
        value,
        issue: issue ?? (value === null ? 'invalid_value' : null),
        selected: true,
      },
    });
  };

  for (const pattern of patterns) {
    const name = escapeRegex(pattern.name).replace(/\\ /g, '\\s+');
    const before = new RegExp(
      `\\b${name}\\b\\s*(?:(?:got|gained|lost|went\\s+down(?:\\s+by)?|minus|negative)\\s*|:\\s*)?(-?\\d+(?:\\.\\d+)?)(?![\\d.])(?:\\s+points?)?`,
      'gi',
    );
    for (const match of transcript.matchAll(before)) {
      const start = match.index ?? 0;
      const value = parseValue(match[0]);
      const matchName = resolveVoiceName(pattern.name, subjects, nicknames);
      add(
        start,
        start + match[0].length,
        pattern.name,
        matchName.subjectId,
        value,
        matchName.issue,
      );
    }
    const after = new RegExp(
      `(?:negative\\s+|minus\\s+)?-?\\d+(?:\\.\\d+)?(?![\\d.])(?:\\s+points?)?\\s+for\\s+${name}\\b`,
      'gi',
    );
    for (const match of transcript.matchAll(after)) {
      const start = match.index ?? 0;
      const value = parseValue(match[0]);
      const matchName = resolveVoiceName(pattern.name, subjects, nicknames);
      add(
        start,
        start + match[0].length,
        pattern.name,
        matchName.subjectId,
        value,
        matchName.issue,
      );
    }
  }

  matches.sort((a, b) => a.start - b.start);
  const clauses = transcript.split(/[,;]|\band\b/i);
  for (const clause of clauses) {
    const clauseStart = transcript.indexOf(clause);
    const value = parseValue(clause);
    const hasNumericValue = /(?:negative\s+|minus\s+)?-?\d+(?:\.\d+)?/i.test(clause);
    if (!hasNumericValue) continue;
    if (/(?:actually|make\s+that|correction|instead)/i.test(clause)) continue;
    const alreadyCovered = matches.some(
      ({ start, end }) => start < clauseStart + clause.length && end > clauseStart,
    );
    if (alreadyCovered) continue;
    const forName = /\bfor\s+(.+?)\s*$/i.exec(clause)?.[1];
    const beforeValue =
      /^(.*?)\s*(?:(?:got|gained|lost|went\s+down(?:\s+by)?|:)?\s*)(?:negative\s+|minus\s+)?-?\d+(?:\.\d+)?/i.exec(
        clause,
      )?.[1];
    const candidate = (forName ?? beforeValue ?? '')
      .replace(
        /\b(?:got|gained|lost|went\s+down(?:\s+by)?|negative|minus|points?|score|and|then)\b/gi,
        '',
      )
      .trim();
    if (!candidate) continue;
    const matchName = resolveVoiceName(candidate, subjects, nicknames);
    matches.push({
      start: transcript.indexOf(clause),
      end: transcript.indexOf(clause) + clause.length,
      row: {
        id: `voice-${matches.length + 1}`,
        spokenName: candidate,
        subjectId: matchName.subjectId,
        value,
        issue: value === null ? 'invalid_value' : matchName.issue,
        selected: true,
      },
    });
  }

  const rows = matches.sort((a, b) => a.start - b.start).map(({ row }) => row);
  const correction = /(?:actually|make\s+that|correction|instead)[^\d-]*(-?\d+)\s*$/i.exec(
    transcript,
  );
  if (correction && rows.length) {
    const corrected = Number(correction[1]);
    if (Number.isSafeInteger(corrected)) rows[rows.length - 1]!.value = corrected;
  }
  return flagRepeatedMentions(rows);
}
