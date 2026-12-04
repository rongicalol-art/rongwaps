/** A lesson part's key in `sentencesRead`: written by the Sentences screen, read by the after-quiz suggestion. */
export function sentencePartKey(bookId: number, lessonId: number, partId: number): string {
  return `${bookId}:${lessonId}:${partId}`;
}
