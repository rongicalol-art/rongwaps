#!/usr/bin/env python3
"""Moves the start and end of recorded sentences to the pauses around them.

The aligners (alignVocabularyExampleAudio.py, align_mms.py) mark where the model is sure of a letter, so a range
could stop before the last vowel did, or start after the first consonant. The book's tracks are silent between
sentences: this reads the sound itself and settles each range there. No model.

  --cards  content/audio/vocabulary_example_audio.json (Books 1-3)
  --lines  content/dialogueAlignment-book{2,3}.json (Book 1's lines run to the next one on purpose)

Usage (needs numpy, ffmpeg and the downloaded tracks, like the aligners; prints the changes, writes with --apply):
  output/align-venv/bin/python scripts/audio/settleRecordingRanges.py --cards --lines [--book 3] [--apply]
"""
import argparse
import hashlib
import json
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CARDS = ROOT / 'content/audio/vocabulary_example_audio.json'
LINES = {book: ROOT / f'content/dialogueAlignment-book{book}.json' for book in (2, 3)}
TRACKS = {1: 'output/official-audio/book1', 2: 'output/official-audio/book2/originals', 3: 'output/official-audio/book3'}
RATE = 16000
HOP = 160  # samples in one step of 10 ms
QUIETER = 26  # dB under the sentence's own voice counts as a pause
LEAD, TAIL = 0.08, 0.12  # seconds of air kept before and after the voice
WORD_GAP = 12  # steps: a shorter gap is inside a word
BREAK = 40  # steps: a shorter break belongs to the card's sentence (the speakers wait longer between two entries)
MOST = 1.0  # seconds: a longer move means the range was wrong, not a little off, so it is left alone and reported


@lru_cache(maxsize=2)
def loudness(book, track):
    """dB of every 10 ms of a track."""
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', str(ROOT / TRACKS[book] / track), '-f', 's16le', '-ac', '1',
                          '-ar', str(RATE), '-'], capture_output=True, check=True).stdout
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
    frames = samples[:len(samples) // HOP * HOP].reshape(-1, HOP)
    return 20 * np.log10(np.sqrt((frames ** 2).mean(axis=1)) + 1e-6)


def voice_runs(level, start, end):
    """The stretches of voice in the whole track, judged by how loud [start, end] is, and the ones inside it."""
    a, b = int(start * 100), min(len(level), int(end * 100))
    steps = np.flatnonzero(level > np.percentile(level[a:b], 90) - QUIETER)
    breaks = np.flatnonzero(np.diff(steps) > WORD_GAP)
    runs = list(zip(steps[np.r_[0, breaks + 1]], steps[np.r_[breaks, -1]] + 1))
    inside = [i for i, (x, y) in enumerate(runs) if min(y, b) - max(x, a) >= 8 or (x >= a and y <= b)]
    return runs, inside


def settle_card(level, start, end):
    runs, inside = voice_runs(level, start, end)
    if not inside:
        return start, end
    first, last = inside[0], inside[-1]
    while first > 0 and runs[first][0] - runs[first - 1][1] < BREAK:
        first -= 1
    while last + 1 < len(runs) and runs[last + 1][0] - runs[last][1] < BREAK:
        last += 1
    return max(0.0, runs[first][0] / 100 - LEAD), min(len(level) / 100, runs[last][1] / 100 + TAIL)


def settle_line(level, start, end, after, before):
    """Only follows a voice that is already sounding at the edge; `after` and `before` are the neighbours' edges."""
    runs, inside = voice_runs(level, start, end)
    if not inside:
        return start, end
    first, last = runs[inside[0]][0] / 100 - LEAD, runs[inside[-1]][1] / 100 + TAIL
    return max(after, min(start, first)), min(before, max(end, last))


def cards(book, apply):
    content = json.loads(CARDS.read_text())
    late, odd, checked = [], [], set()
    for key, entry in sorted(content['examples'].items(), key=lambda item: item[1]['alignment']['track']):
        audio = entry.get('audio')
        if not audio or (book and entry['bookId'] != book):
            continue
        if entry['alignment'].get('source') == 'dialogue':
            continue  # cut from a dialogue line, maybe at a comma: the next clause follows after a short break
        track = entry['alignment']['track']
        if track not in checked:
            path = ROOT / TRACKS[entry['bookId']] / track
            if hashlib.sha256(path.read_bytes()).hexdigest() != content['tracks'][track]['sha256']:
                raise SystemExit(f'{path} is not the track the ranges were made from.')
            checked.add(track)
        start, end = (round(value, 2) for value in settle_card(loudness(entry['bookId'], track), audio['start'], audio['end']))
        if max(abs(start - audio['start']), abs(end - audio['end'])) > MOST:
            odd.append(f"{key} {audio['start']}-{audio['end']} -> {start}-{end} {entry['traditional']}")
            continue
        if end - audio['end'] > TAIL:
            late.append((round(end - audio['end'], 2), key, entry['traditional'][-12:]))
        audio['start'], audio['end'] = start, end
    for row in sorted(late, reverse=True):
        print('  ended %.2f s too early: %s ...%s' % row)
    print(f'cards: {len(late)} sentences lost the end of a word; {len(odd)} left alone (would move more than {MOST:.0f} s)')
    print(''.join(f'  {row}\n' for row in odd), end='')
    if apply:
        CARDS.write_text(json.dumps(content, ensure_ascii=False, indent=2) + '\n')


def lines(book, apply):
    content = json.loads(LINES[book].read_text())
    count = 0
    for key, reading in content.items():
        spoken = [line for line in reading['lines'] if not line.get('unmatched') and line['end'] > line['start']]
        for index, line in enumerate(spoken):
            after = spoken[index - 1]['end'] if index else 0.0
            before = spoken[index + 1]['start'] if index + 1 < len(spoken) else float('inf')
            if not line['chars']:
                continue
            start, end = (round(value, 2) for value in settle_line(
                loudness(book, reading['audioFile']), line['start'], line['end'], after, before))
            if line['start'] - start > MOST or end - line['end'] > MOST:
                print(f"  left alone: {key} line {line['index']} {line['start']}-{line['end']} -> {start}-{end}")
                continue
            if start < line['start'] or end > line['end']:
                count += 1
                if line['start'] - start > 0.12 or end - line['end'] > TAIL + 0.1:
                    print(f"  {key} line {line['index']}: starts {line['start'] - start:.2f} s earlier, ends {end - line['end']:.2f} s later")
            line['start'] = line['chars'][0]['start'] = start
            line['end'] = line['chars'][-1]['end'] = end
    print(f'Book {book} lines: {count} settled')
    if apply:
        LINES[book].write_text(json.dumps(content, ensure_ascii=False, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--cards', action='store_true')
    parser.add_argument('--lines', action='store_true')
    parser.add_argument('--book', type=int, choices=list(TRACKS))
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    if args.cards:
        cards(args.book, args.apply)
    if args.lines:
        for book in LINES:
            if args.book in (None, book):
                lines(book, args.apply)


if __name__ == '__main__':
    main()
