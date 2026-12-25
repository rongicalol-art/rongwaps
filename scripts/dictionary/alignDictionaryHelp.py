"""
The dictionary in Indonesian and Vietnamese, from two free dictionaries made from CC-CEDICT like ours:

  Indonesian  CC-CIDICT (Harmony Mandarin, MDBG)   https://cidict.org/                    CC BY-SA 4.0
  Vietnamese  CVDICT (Phong Phan)                  https://github.com/ph0ngp/CVDICT       CC BY-SA 4.0

  python3 scripts/dictionary/alignDictionaryHelp.py id <cidict_ts.u8>
  python3 scripts/dictionary/alignDictionaryHelp.py vi <CVDICT.u8>

writes content/help/<language>/dictionary.tsv: one line per row of public/data/dictionary/ (row id, word, then one
field per English sense). `=` stays as it is in English (measure words, "Taiwan pr.", surnames, or not translated);
an empty field is a sense that a neighbour's text already says. And characters.tsv: the short meaning of each character
in public/data/breakdowns/. Corrections and our own translations belong in dictionary-own.tsv, which is laid over these
files when the app is built (scripts/performance/dictionaryHelp.ts); run it again after a change there, for the characters.

Their entries mostly have the same senses in the same order. Where they do not, words that go together ("to calculate"
and "tính toán"), learned from the rows that do line up, decide which text belongs to which sense.
"""
import collections
import glob
import itertools
import json
import re
import sys
import unicodedata

HAN = '㐀-鿿'
TONES = {'a': 'āáǎàa', 'e': 'ēéěèe', 'i': 'īíǐìi', 'o': 'ōóǒòo', 'u': 'ūúǔùu', 'ü': 'ǖǘǚǜü'}
STOP = set('to a an the of or and in on for with by be is are as at from sb sth etc esp e g i one s it that this into its not used also fig lit coll'.split())
# Senses that are data, not a meaning. They stay as they are; the app reads them.
DATA = re.compile(r'^(CL:|also pr\.|Taiwan pr\.|Beijing pr\.|colloquial pr\.|pr\. \[|old pr\.|surname\b|two-character surname)', re.I)

CLASSIFIER = {'id': r'\(?(?:KP|KH|CL|SM|B|ALAT|j\.\s?kel\.?|[Kk]elas|[Kk]lasifier|[Kk]uantifier|[Kk]ata penggolong)\)?', 'vi': r'(?:LT|CL|[Ll]ượng từ)'}
THEIR_DATA = {
    'id': r'^\W*(?:%s\s*:?\s*[%s].*|KP\s*:.*|buah\s*:\s*[%s].*|[^%s\[]*\b(?:Taiwan|taiwan|dibaca|diucapkan|dilafalkan|[Pp]elafalan|[Pp]engucapan)\b[^%s\[]*\[[A-Za-z][^%s]*|(?:[Mm]arga|[Nn]ama keluarga|[Nn]ama marga)(?: dua karakter| ganda| dua suku kata)?\s+(?:\[|[A-Z][a-zü]*(?:\s*\([^)]*\))?$).*)$' % ((CLASSIFIER['id'],) + (HAN,) * 5),
    'vi': r'^\W*(?:%s\s*:?\s*[%s].*|LT\s*:.*|[^%s\[]*(?:Đài Loan|đọc|phát âm|phiên âm|âm)\b[^%s\[]*\[[A-Za-z][^%s]*|họ(?: kép| hai chữ)?\s+(?:\[|[A-ZĐÀ-Ỹ][^\s;]*(?:\s[A-ZĐÀ-Ỹ][^\s;]*)?(?:\s*\([^)]*\))?$).*)$' % ((CLASSIFIER['vi'],) + (HAN,) * 4),
}
BOUND_FORM = {
    'id': r'^\(*(?:bentuk (?:terikat|yang terikat|gabungan)|morfem terikat|terikat|bound form)[):]+\s*',
    'vi': r'^\(*(?:(?:dạng|hình thức|hình thái|hình vị|từ)(?: bị)?(?: (?:kết hợp|ràng buộc|phụ thuộc|liên kết|hạn chế|giới hạn|ghép|cố định))?|dùng trong từ ghép)[):]+\s*',
}
REFERENCES = {
    'id': [(r'(?:Taiwan |old |archaic |erroneous |common erroneous |Japanese )?variant of', 'varian dari'), (r'used in', 'dipakai dalam'), (r'see also', 'lihat juga'), (r'see', 'lihat'),
           (r'same as', 'sama dengan'), (r'also written', 'juga ditulis'), (r'abbr\. (?:for|of)', 'singkatan dari'), (r'erhua (?:form|variant) of', 'bentuk er dari'), (r'short (?:name )?for', 'singkatan dari')],
    'vi': [(r'(?:Taiwan |old |archaic |erroneous |common erroneous |Japanese )?variant of', 'biến thể của'), (r'used in', 'dùng trong'), (r'see also', 'xem thêm'), (r'see', 'xem'),
           (r'same as', 'giống như'), (r'also written', 'cũng viết là'), (r'abbr\. (?:for|of)', 'viết tắt của'), (r'erhua (?:form|variant) of', 'dạng nhi hóa của'), (r'short (?:name )?for', 'viết tắt của')],
}
# Their pointers, where our sense may be a real meaning ("coordinate" for "xem 坐標|坐标[zuo4 biao1]").
POINTER = {
    'id': r'(?:varian(?: lama)?(?: tidak resmi)? dari|variasi dari|variant of|lihat(?: juga)?|juga (?:ditulis|tertulis)|(?:digunakan|dipakai) dalam|bentuk erhua dari|sama (?:seperti|dengan))',
    'vi': r'(?:biến thể(?: cũ| không chính thức)? của|xem(?: thêm| cũng)?|cũng viết(?: là)?|giống(?: như)?|dùng trong)',
}
JOINERS = {'id': ('atau', 'dan'), 'vi': ('hoặc', 'và')}


def accent(pinyin):
    """"ni3 hao3" as "nǐ hǎo"."""
    out = []
    for syllable in pinyin.split():
        match = re.match(r'^([A-Za-züÜ:]+)([1-5])$', syllable.replace('u:', 'ü').replace('U:', 'Ü').replace('v', 'ü'))
        if not match:
            out.append(syllable)
            continue
        base, tone = match.group(1), int(match.group(2))
        low = base.lower()
        at = next((low.find(vowel) for vowel in ('a', 'e', 'ou') if vowel in low), -1)
        if at < 0:
            at = max((place for place, letter in enumerate(low) if letter in 'aeiouü'), default=-1)
        if tone == 5 or at < 0:
            out.append(base)
            continue
        marked = TONES[low[at]][tone - 1]
        out.append(base[:at] + (marked.upper() if base[at].isupper() else marked) + base[at + 1:])
    return ' '.join(out)


flat = lambda pinyin: re.sub(r"[\s'’·]", '', unicodedata.normalize('NFC', (pinyin or '').lower()))
toneless = lambda pinyin: ''.join(letter for letter in unicodedata.normalize('NFD', pinyin) if not unicodedata.combining(letter))
chinese = lambda text: collections.Counter(re.findall('[%s]+' % HAN, text))
parts_of = lambda text: [part.strip() for part in re.split(r';(?![^(]*\))', text) if part.strip()]


def read_cedict(path):
    entries = collections.defaultdict(list)
    for line in open(path, encoding='utf-8'):
        match = None if line.startswith('#') else re.match(r'^(\S+) (\S+) \[([^\]]*)\] /(.*)/\s*$', line.rstrip('\n'))
        if match:
            traditional, simplified, pinyin, senses = match.groups()
            entries[(traditional, simplified, flat(accent(pinyin)))].append(senses.split('/'))
    return entries


def tidy(language, senses):
    """Their senses without measure words, readings and surnames, which our rows keep apart."""
    inside, whole = re.compile(r'\s*\(' + CLASSIFIER[language] + r'\s*:[^)]*\)'), re.compile(THEIR_DATA[language])
    out = []
    for sense in senses:
        parts = [part.strip() for part in inside.sub('', sense).split(';')]
        kept = [part for part in parts if part and not whole.match(part)]
        if kept:
            out.append('; '.join(kept))
    return out


def english_words(text):
    words = re.findall(r'[a-z]+', re.sub(r'\[[^\]]*\]', ' ', text.lower()))
    return {word[:-1] if len(word) > 4 and word.endswith('s') and not word.endswith('ss') else word for word in words if word not in STOP}


def their_words(language, text):
    words = re.findall(r'[a-zà-ỹđ]+', re.sub(r'\[[^\]]*\]', ' ', text.lower()))
    return set(words + [' '.join(pair) for pair in zip(words, words[1:])] if language == 'vi' else words)


class Aligner:
    def __init__(self, language, path):
        self.language = language
        self.rows = {}
        for shard in sorted(glob.glob('public/data/dictionary/shard-*.json')):
            for row, simplified, traditional, pinyin, senses in json.load(open(shard))['items']:
                self.rows[row] = (traditional or simplified, simplified, pinyin, senses)
        self.exact = read_cedict(path)
        self.by_sound, self.by_word, self.by_simplified = (collections.defaultdict(list) for _ in range(3))
        for (traditional, simplified, pinyin), entries in self.exact.items():
            self.by_sound[(traditional, toneless(pinyin))].append(entries)
            self.by_word[traditional].append(entries)
            self.by_simplified[(simplified, pinyin)].append(entries)
        self.readings = collections.Counter(row[0] for row in self.rows.values())
        self.memory = collections.defaultdict(collections.Counter)
        self.pairs, self.best = {}, {}

    def entries_of(self, row):
        """Their entries for one of our rows, with the measure words and readings taken out; other tones and spellings when nothing matches exactly."""
        traditional, simplified, pinyin, _ = self.rows[row]
        found = self.exact.get((traditional, simplified, flat(pinyin)))
        if not found:
            for options, only in ((self.by_sound.get((traditional, toneless(flat(pinyin)))), True), (self.by_word.get(traditional), self.readings[traditional] == 1), (self.by_simplified.get((simplified, flat(pinyin))), True)):
                if options and len(options) == 1 and only:
                    found = options[0]
                    break
        return [senses for senses in (tidy(self.language, entry) for entry in found or []) if senses]

    @staticmethod
    def meanings(senses):
        return [place for place, sense in enumerate(senses) if not DATA.match(sense)]

    def candidates(self, row):
        """Every order of their entries that has as many senses as ours, with the same Chinese inside."""
        entries, senses = self.entries_of(row), self.rows[row][3]
        places = self.meanings(senses)
        options = list(entries)
        for size in (2, 3):
            if size <= len(entries) < 6:
                options += [sum(order, []) for order in itertools.permutations(entries, size)]
        options = [option for option in options if len(option) == len(places)]
        differ = lambda option: sum(chinese(senses[place]) != chinese(text) for place, text in zip(places, option))
        same = [option for option in options if differ(option) == 0]
        return places, same or [option for option in options if differ(option) <= len(places) / 3], entries

    def learn(self, aligned):
        """How strongly each English word goes with each of theirs, over all rows that line up."""
        ours, theirs, both = collections.Counter(), collections.Counter(), collections.Counter()
        self.memory.clear()
        for row, texts in aligned.items():
            for place, text in texts.items():
                sense = self.rows[row][3][place]
                self.memory[sense.strip()][text] += 1
                left, right = english_words(sense), their_words(self.language, text)
                if len(left) > 8:
                    continue
                ours.update(left)
                theirs.update(right)
                both.update(itertools.product(left, right))
        self.pairs = {pair: strength for pair, count in both.items() if (strength := 2 * count / (ours[pair[0]] + theirs[pair[1]])) >= 0.02}
        self.best = collections.defaultdict(float)
        for (word, _), strength in self.pairs.items():
            self.best[word] = max(self.best[word], strength)

    def alike(self, sense, text):
        left, right = english_words(sense), their_words(self.language, text)
        if not left or not right:
            return 1.0 if chinese(sense) and chinese(sense) == chinese(text) else 0.0
        score = sum(max((self.pairs.get((word, other), 0) for other in right), default=0) / self.best[word] if self.best.get(word) else 0 for word in left) / len(left)
        return score * 0.7 + (0.3 if chinese(sense) == chinese(text) else 0) if chinese(sense) else score

    def in_order(self, senses, texts):
        """The texts in the order of our senses: one is moved, or two change places, only when that fits clearly better."""
        size = len(senses)
        table = [[self.alike(sense, text) for text in texts] for sense in senses]
        order = list(range(size))
        fit = lambda candidate: sum(table[place][candidate[place]] for place in range(size))
        for _ in range(size):
            now, best = fit(order), None
            for i, j in itertools.permutations(range(size), 2):
                moved = order[:i] + order[i + 1:]
                moved.insert(j, order[i])
                swapped = list(order)
                swapped[i], swapped[j] = swapped[j], swapped[i]
                for candidate in (moved, swapped):
                    gain = fit(candidate) - now
                    if gain > 0.6 and (best is None or gain > best[0] + 1e-9):
                        best = (gain, candidate)
            if best is None:
                break
            order = best[1]
        return [texts[place] for place in order]

    def lined_up(self, second):
        out = {}
        for row in self.rows:
            places, options, _ = self.candidates(row)
            if not places or not options:
                continue
            senses = [self.rows[row][3][place] for place in places]
            if second:
                option = max(options, key=lambda texts: sum(self.alike(sense, text) for sense, text in zip(senses, texts)))
                option = self.in_order(senses, option)
            elif len(options) > 1 and len(self.entries_of(row)) > 1:
                continue  # several orders are possible: no example to learn from
            else:
                option = options[0]
            out[row] = dict(zip(places, option))
        return out

    def shared_out(self, senses, entries):
        """Another number of senses. Of several entries (和平 is peace, and a district of Shenyang) each of our senses takes the one most like it; one that is like none of them stays with the sense before it."""
        likeness = [[max(self.alike(sense, text) for text in entry) for entry in entries] for sense in senses]
        owners = []
        for line in likeness:
            best = max(range(len(entries)), key=lambda at: (line[at], sum(other[at] for other in likeness), -len(' '.join(entries[at]))))
            owners.append(best if line[best] >= 0.2 or not owners else owners[-1])
        out = [None] * len(senses)
        for at in set(owners):
            places, texts = [place for place, owner in enumerate(owners) if owner == at], entries[at]
            enough = len(texts) >= len(places)
            if len(texts) * 2 <= len(places):
                # Several meanings run together in one text ("menendang; bermain (sepak bola)") are shared out over our senses.
                texts = [part for text in texts for part in parts_of(text)]
            for place, text in zip(places, self.spread([senses[place] for place in places], texts, enough)):
                out[place] = text
        return out

    def spread(self, senses, texts, enough):
        """Each of their texts goes, in order, to the sense it is most like. A sense left without one is covered (''), or None."""
        near = lambda at, place: 0.05 if min(place / len(senses), 1) <= (at + 1) / len(texts) and (place + 1) / len(senses) >= at / len(texts) else 0
        table = [[self.alike(sense, text) + near(at, place) for place, sense in enumerate(senses)] for at, text in enumerate(texts)]
        total, came = [table[0][:]], [[0] * len(senses)]
        for row in table[1:]:
            line, back, best = [], [], 0
            for place, score in enumerate(row):
                if total[-1][place] > total[-1][best]:
                    best = place
                line.append(total[-1][best] + score)
                back.append(best)
            total.append(line)
            came.append(back)
        place = max(range(len(senses)), key=lambda at: total[-1][at])
        path = [place]
        for back in came[:0:-1]:
            place = back[place]
            path.append(place)
        given = collections.defaultdict(list)
        for text, place in zip(texts, path[::-1]):
            given[place].append(text)
        covered = lambda at: enough or max(line[at] for line in table) >= 0.28
        return ['; '.join(given[at]) if at in given else '' if covered(at) else None for at in range(len(senses))]

    def reference(self, sense):
        """"variant of 和[he2]": the pointer's own words, around the same Chinese."""
        for pattern, text in REFERENCES[self.language]:
            match = re.match(r'^(?:%s)\s+(.*)$' % pattern, sense.strip(), re.I)
            if match and not re.search('[A-Za-z]', re.sub(r'\[[^\]]*\]|\b(?:or|and)\b', '', match.group(1))):
                either, also = JOINERS[self.language]
                return text + ' ' + re.sub(r'\bor\b', either, re.sub(r'\band\b', also, match.group(1)))
        return None

    def followed(self, sense, text):
        """Where they only point to another word, that word's own text for our sense."""
        match = None if re.match(r'(?:\([^)]*\) )?(?:used|see|cf\b|same as|(?:old )?variant|simplified form)', sense) else re.match(r'^%s\s+([%s]+)(?:\|[%s]+)?(?:\[([^\]]*)\])?$' % (POINTER[self.language], HAN, HAN), text or '', re.I)
        if not match:
            return text
        found = self.by_sound.get((match.group(1), toneless(flat(accent(match.group(2) or ''))))) or self.by_word.get(match.group(1)) or []
        texts = [text for entries in found for entry in entries for text in tidy(self.language, entry) if not re.match(POINTER[self.language], text, re.I)]
        best = max(texts, key=lambda text: self.alike(sense, text), default=None)
        return best if best and (len(texts) == 1 or self.alike(sense, best) >= 0.2) else text

    def remembered(self, sense):
        """How the same English sense was translated elsewhere; a single word only when it is nearly always the same."""
        known = self.memory.get(sense.strip())
        if not known:
            return None
        text, count = known.most_common(1)[0]
        return text if len(english_words(sense)) >= 2 or (sum(known.values()) >= 3 and count / sum(known.values()) >= 0.7) else None

    def display(self, sense, text):
        if not text:
            return text
        if re.match(r'^\s*\(bound form\)', sense, re.I):
            text = re.sub(BOUND_FORM[self.language], '', text)
        # The Chinese inside is ours: they sometimes print one spelling twice (黑龍江|黑龍江).
        phrase = '[%s](?:[%s%s]*[%s])?' % (HAN, HAN, '，、' if re.search('[，、]', sense) else '', HAN)
        named = '%s(?:\\|%s)?(?:\\[[^\\]]*\\])?' % (phrase, phrase)
        ours = {form: whole for whole in re.findall(named, sense) for form in re.findall(phrase, whole)}
        text = re.sub(named, lambda match: next((ours[form] for form in re.findall(phrase, match.group(0)) if form in ours), match.group(0)), text)
        # A reading on its own ("[hui3]") as people write it; readings of a word are read by the app.
        text = re.sub(r'(?<![%s])\[([A-Za-zü:]+[1-5](?: [A-Za-zü:]+[1-5])*)\]' % HAN, lambda match: accent(match.group(1)), text)
        return re.sub(r'\s+', ' ', text).strip()

    def run(self):
        self.learn(self.lined_up(False))
        aligned = self.lined_up(True)
        self.learn(aligned)
        index = {item[0]: item[6] for item in json.load(open('public/data/search/dictionary-search-index.json'))['items']}
        out, waiting = {}, []
        for row, (word, _, _, senses) in self.rows.items():
            places = self.meanings(senses)
            texts = dict(aligned.get(row, {}))
            pointers = {place: text for place in places if (text := self.reference(senses[place]))}
            places = [place for place in places if place not in pointers]
            if not texts and places:
                # Their words for a pointer are not needed, and belong to no other sense.
                pointed = {form for place in pointers for form in chinese(senses[place])}
                without = lambda text: '; '.join(part for part in parts_of(text) if pointed.isdisjoint(chinese(part)))
                entries = [kept for entry in self.entries_of(row) if (kept := [text for text in map(without, entry) if text])]
                if entries:
                    texts = dict(zip(places, self.shared_out([senses[place] for place in places], entries)))
                for place in places:
                    if texts.get(place) is None:
                        texts[place] = self.remembered(senses[place])
                # A rare word whose main meaning is there does not get a leftover in English beside it.
                if index.get(row, 0) < 14 and any(texts[place] for place in places):
                    texts = {place: '' if text is None else text for place, text in texts.items()}
            texts = {place: self.followed(senses[place], text) for place, text in texts.items()} | pointers
            out[row] = [self.display(sense, texts.get(place)) for place, sense in enumerate(senses)]
            waiting += [(row, place) for place in places if texts.get(place) is None]
        return out, waiting, index


def gloss_parts(text):
    plain = re.sub(r'\([^)]*\)', ' ', text.lower())
    return [re.sub(r'\s+', ' ', re.sub(r'^\s*(?:to|an?|the)\s+', '', part)).strip() for part in re.split('[;,/]', plain) if part.strip()]


def character_meanings(aligner, texts, index):
    """A character's meaning in its breakdown ("good, excellent, fine; proper"), from the dictionary senses that say the same."""
    by_character = collections.defaultdict(list)
    for row, (word, simplified, _, _) in aligner.rows.items():
        for form in {word, simplified}:
            if len(form) == 1:
                by_character[form].append(row)
    out = {}
    for shard in sorted(glob.glob('public/data/breakdowns/shard-*.json')):
        for item in json.load(open(shard))['items']:
            character, meaning = item['character'], (item.get('definition') or '').strip()
            # A pointer ("variant of 考") stays English: the app follows it.
            if not meaning or re.match('(?:(?:old |archaic |popular )?variant of|used in|see(?: also)?|also written|same as) [%s]' % HAN, meaning, re.I):
                continue
            rows = sorted(by_character.get(character, []), key=lambda row: (aligner.rows[row][0] != character, -index.get(row, 0)))
            senses = [(sense, text) for row in rows for sense, text in zip(aligner.rows[row][3], texts[row]) if text and not DATA.match(sense) and aligner.reference(sense) is None]
            found = []
            for wanted in gloss_parts(meaning):
                match = next((text for sense, text in senses if wanted in gloss_parts(sense)), None)
                if match and match not in found:
                    found.append(match)
            if not found and senses:
                found = [max(senses, key=lambda pair: len(english_words(pair[0]) & english_words(meaning)))[1]]
            if found:
                out[character] = '; '.join(dict.fromkeys(parts_of(re.sub(r'\s*\([^)]*\)', '', '; '.join(found[:3]))))) or found[0]
    return out


if __name__ == '__main__':
    language, path = sys.argv[1], sys.argv[2]
    aligner = Aligner(language, path)
    texts, waiting, index = aligner.run()
    with open(f'content/help/{language}/dictionary.tsv', 'w', encoding='utf-8') as file:
        for row in sorted(texts):
            if any(text is not None for text in texts[row]):
                file.write('\t'.join([str(row), aligner.rows[row][0], *('=' if text is None else text for text in texts[row])]) + '\n')
    # Our own translations count for the characters too.
    for line in open(f'content/help/{language}/dictionary-own.tsv', encoding='utf-8'):
        row, place, _, _, text = line.rstrip('\n').split('\t')
        texts[int(row)][int(place)] = text
    characters = character_meanings(aligner, texts, index)
    with open(f'content/help/{language}/characters.tsv', 'w', encoding='utf-8') as file:
        for character in sorted(characters):
            file.write(f'{character}\t{characters[character]}\n')
    print(language, 'rows', len(texts), 'with a translation', sum(any(row) for row in texts.values()), 'characters', len(characters))
    print('senses still in English', len(waiting), 'of common words', sum(index.get(row, 0) >= 14 for row, _ in waiting))
