/**
 * Saaras takes hint words (keyterms) so it can spell rare names. Now and then it writes
 * the hints themselves into the answer, for example "CRM, Hinglish, CTC, LPA, SMB" when
 * the candidate said "inside sales". Answers are scored from the transcript, so nobody
 * may get credit for words they never said.
 */

/** This many different hints in one answer is suspicious enough to check. */
export const LEAK_HINT_COUNT = 3;

/** How many different hints appear in the transcript as whole words. */
export function countHintsUsed(transcript: string, hints: string[]): number {
  let rest = transcript.normalize("NFC").toLowerCase();
  let used = 0;
  // Longest first, so "Zoho CRM" is not counted again as "CRM"
  const terms = Array.from(
    new Set(hints.map((h) => h.normalize("NFC").trim().toLowerCase()).filter(Boolean)),
  ).sort((a, b) => b.length - a.length);

  for (const term of terms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const wholeWord = new RegExp(
      `(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])`,
      "gu",
    );
    const without = rest.replace(wholeWord, " ");
    if (without !== rest) used += 1;
    rest = without;
  }
  return used;
}

/**
 * Transcribes with hints. If the answer looks like leaked hints, transcribes the same
 * audio again without any and uses that instead. If the second try fails, the first
 * answer is kept, so the call goes on.
 */
export async function transcribeWithHints<T extends { transcript: string }>(
  hints: string[],
  transcribe: (hints: string[]) => Promise<T>,
): Promise<T> {
  const first = await transcribe(hints);
  if (countHintsUsed(first.transcript, hints) < LEAK_HINT_COUNT) return first;
  try {
    const plain = await transcribe([]);
    return plain.transcript ? plain : first;
  } catch (err) {
    console.warn("Could not re-check a transcript full of hint words.", err);
    return first;
  }
}
