"""The readings of the Ministry of Education's 重編國語辭典修訂本, for checking ours (scripts/pronunciation/buildTaiwanWords.ts).

Download "dict_revised_2015_<date>.zip" from https://language.moe.gov.tw/001/Upload/Files/site_content/M0001/respub/dict_reviseddict_download.html
(CC BY-ND 3.0 TW), take the .xlsx out of it, then:
  python3 scripts/pronunciation/moeReadings.py <file.xlsx> output/pronunciation/moe-revised.json
Needs openpyxl. The output is gitignored: nothing of the dictionary itself is in the app.
"""
import json
import sys

import openpyxl

rows = openpyxl.load_workbook(sys.argv[1], read_only=True).worksheets[0].iter_rows(values_only=True)
header = [str(name) for name in next(rows)]
column = lambda text: next(index for index, name in enumerate(header) if text in name)
word, pinyin, zhuyin, order = column('字詞名'), column('漢語拼音'), column('注音'), column('多音排序')
items = [[str(row[word]).strip(), str(row[pinyin]).strip(), str(row[zhuyin] or '').strip(), str(row[order] or '')] for row in rows if row[word] and row[pinyin]]
with open(sys.argv[2], 'w', encoding='utf-8') as out:
    json.dump(items, out, ensure_ascii=False)
print(len(items), 'readings')
