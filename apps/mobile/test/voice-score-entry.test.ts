import { describe, expect, it } from 'vitest';
import {
  decodeVoiceModelRows,
  interpretVoiceTranscript,
  selectVoiceTranscript,
  validateModelRows,
} from '../src/voice-score-entry';

const roster = [
  { id: 'bryan', name: 'Bryan' },
  { id: 'devin', name: 'Devin' },
  { id: 'emily', name: 'Emily' },
  { id: 'derek', name: 'Derek' },
];

describe('voice score interpretation', () => {
  it('uses the first usable recognition alternative for the entire utterance', () => {
    expect(
      selectVoiceTranscript([
        { transcript: '  ' },
        { transcript: ' Bryan got 12. Emily lost 7. ' },
        { transcript: 'Brian got 12. Emily lost 7.' },
      ]),
    ).toBe('Bryan got 12. Emily lost 7.');
    expect(selectVoiceTranscript([])).toBe('');
  });

  it('uses the native model content when raw generation includes non-JSON text', () => {
    const content = '{"entries":[{"spokenName":"Emily","value":-7}]}';
    expect(
      decodeVoiceModelRows({ text: `${content}<|im_end|>`, content }, roster)[0],
    ).toMatchObject({
      subjectId: 'emily',
      value: -7,
    });
    expect(decodeVoiceModelRows({ text: content, content: '' }, roster)[0]).toMatchObject({
      subjectId: 'emily',
      value: -7,
    });
  });

  it('reports cut off model output without suggesting a partial batch', () => {
    expect(() =>
      decodeVoiceModelRows({ text: '{"entries":[', stopped_limit: true }, roster),
    ).toThrow('The model output was cut off.');
  });

  it('interprets name-first and value-first score changes with spoken signs', () => {
    expect(
      interpretVoiceTranscript(
        'Bryan got 5 points, Devin lost 7, Emily gained 4, Derek went down by 6',
        roster,
      ).map(({ subjectId, value, issue }) => ({ subjectId, value, issue })),
    ).toEqual([
      { subjectId: 'bryan', value: 5, issue: null },
      { subjectId: 'devin', value: -7, issue: null },
      { subjectId: 'emily', value: 4, issue: null },
      { subjectId: 'derek', value: -6, issue: null },
    ]);
    expect(
      interpretVoiceTranscript('5 points for Bryan; negative 7 for Devin', roster).map(
        ({ subjectId, value }) => [subjectId, value],
      ),
    ).toEqual([
      ['bryan', 5],
      ['devin', -7],
    ]);
    expect(
      interpretVoiceTranscript(
        '5 points for Bryan, negative 7 for Devin, 4 for Emily, and minus 6 for Derek',
        roster,
      ).map(({ subjectId, value }) => [subjectId, value]),
    ).toEqual([
      ['bryan', 5],
      ['devin', -7],
      ['emily', 4],
      ['derek', -6],
    ]);
  });

  it('marks unknown and ambiguous names for review instead of guessing', () => {
    const rows = interpretVoiceTranscript('Morgan got 4 and Sam got 2', [
      ...roster,
      { id: 'sam-1', name: 'Sam' },
      { id: 'sam-2', name: 'Sam' },
    ]);
    expect(rows.map(({ subjectId, issue }) => [subjectId, issue])).toEqual([
      [null, 'unknown_name'],
      [null, 'ambiguous_name'],
    ]);
  });

  it('uses a remembered nickname as a candidate without skipping review', () => {
    const rows = interpretVoiceTranscript('B got 3', roster, { b: 'bryan' });
    expect(rows[0]).toMatchObject({ subjectId: 'bryan', value: 3, issue: null });
  });

  it('matches a clear likely spoken-name error to the current roster', () => {
    const rows = interpretVoiceTranscript('Devon got 3', roster);
    expect(rows[0]).toMatchObject({
      spokenName: 'Devon',
      subjectId: 'devin',
      value: 3,
      issue: null,
    });
    expect(
      validateModelRows({ entries: [{ spokenName: 'Devon', value: 3 }] }, roster)[0],
    ).toMatchObject({ spokenName: 'Devon', subjectId: 'devin', value: 3, issue: null });
  });

  it('uses a remembered nickname as a fuzzy candidate only for its current subject', () => {
    expect(
      validateModelRows(
        { entries: [{ spokenName: 'Devon', value: 3 }] },
        [{ id: 'bryan', name: 'Bryan' }],
        { Devin: 'bryan' },
      )[0],
    ).toMatchObject({ subjectId: 'bryan', issue: null });
    expect(
      validateModelRows(
        { entries: [{ spokenName: 'Devon', value: 3 }] },
        [{ id: 'bryan', name: 'Bryan' }],
        { Devin: 'removed-subject' },
      )[0],
    ).toMatchObject({ subjectId: null, issue: 'unknown_name' });
  });

  it('leaves likely spoken-name errors unresolved when more than one roster subject fits', () => {
    const rows = interpretVoiceTranscript('Devon got 3', [
      ...roster,
      { id: 'devyn', name: 'Devyn' },
    ]);
    expect(rows[0]).toMatchObject({
      spokenName: 'Devon',
      subjectId: null,
      value: 3,
      issue: 'ambiguous_name',
    });
  });

  it('applies an explicit correction within the same spoken phrase', () => {
    const rows = interpretVoiceTranscript('Bryan got 5, actually make that 6', roster);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ subjectId: 'bryan', value: 6, issue: null });
  });

  it('flags repeated mentions so the Host can resolve the current round value', () => {
    const rows = interpretVoiceTranscript('Bryan got 5, Bryan got 6', roster);
    expect(rows.map(({ subjectId, value, issue }) => [subjectId, value, issue])).toEqual([
      ['bryan', 5, null],
      ['bryan', 6, 'repeated_name'],
    ]);
  });

  it('keeps decimal score values invalid for Host correction', () => {
    expect(interpretVoiceTranscript('Bryan got 2.5 points', roster)[0]).toMatchObject({
      subjectId: 'bryan',
      value: null,
      issue: 'invalid_value',
    });
  });

  it('validates local model output before it becomes a review row', () => {
    expect(validateModelRows({ entries: [{ spokenName: 'Devin', value: -7 }] }, roster)).toEqual([
      {
        id: 'voice-1',
        spokenName: 'Devin',
        subjectId: 'devin',
        value: -7,
        issue: null,
        selected: true,
      },
    ]);
    expect(() => validateModelRows({ entries: [{ spokenName: 'Devin' }] }, roster)).toThrow(
      'malformed score row',
    );
    expect(
      validateModelRows({ entries: [{ spokenName: 'Sam', value: 2 }] }, [
        ...roster,
        { id: 'sam-1', name: 'Sam' },
        { id: 'sam-2', name: 'Sam' },
      ])[0],
    ).toMatchObject({ subjectId: null, issue: 'ambiguous_name' });
    expect(
      validateModelRows(
        { entries: [{ spokenName: 'Sam', value: 2 }] },
        [...roster, { id: 'sam-1', name: 'Sam' }, { id: 'sam-2', name: 'Sam' }],
        { sam: 'sam-2' },
      )[0],
    ).toMatchObject({ subjectId: null, issue: 'ambiguous_name' });
    expect(
      validateModelRows({ entries: [{ spokenName: 'B', value: 2 }] }, roster, { b: 'bryan' })[0],
    ).toMatchObject({ subjectId: 'bryan', issue: null });
    expect(
      validateModelRows(
        { entries: [{ spokenName: 'B', value: 2 }] },
        [...roster, { id: 'b', name: 'B' }],
        { b: 'bryan' },
      )[0],
    ).toMatchObject({ subjectId: null, issue: 'ambiguous_name' });
    expect(
      validateModelRows({ entries: [{ spokenName: 'Sam', value: 2 }] }, roster, {
        sam: 'removed-id',
      })[0],
    ).toMatchObject({ subjectId: null, issue: 'unknown_name' });
    expect(
      validateModelRows(
        {
          entries: [
            { spokenName: 'Bryan', value: 5 },
            { spokenName: 'Bryan', value: 6 },
          ],
        },
        roster,
      ).map(({ issue }) => issue),
    ).toEqual([null, 'repeated_name']);
  });

  it('flags unknown names and rejects non-integer or unsafe model values', () => {
    expect(
      validateModelRows(
        {
          entries: [
            { spokenName: 'Morgan', value: 4 },
            { spokenName: 'Bryan', value: 1.5 },
          ],
        },
        roster,
      ).map(({ subjectId, value, issue }) => [subjectId, value, issue]),
    ).toEqual([
      [null, 4, 'unknown_name'],
      ['bryan', null, 'invalid_value'],
    ]);
    expect(() => validateModelRows({ entries: [] }, roster)).not.toThrow();
    expect(
      validateModelRows(
        { entries: [{ spokenName: 'Bryan', value: Number.MAX_SAFE_INTEGER + 1 }] },
        roster,
      )[0],
    ).toMatchObject({ subjectId: 'bryan', value: null, issue: 'invalid_value' });
    expect(() =>
      validateModelRows({ entries: Array(31).fill({ spokenName: 'Bryan', value: 1 }) }, roster),
    ).toThrow('too many score rows');
  });
});
