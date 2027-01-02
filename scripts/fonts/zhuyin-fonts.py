#!/usr/bin/env python3
"""The small fonts zhuyin is written with (public/fonts/zhuyin-*.woff2, declared in src/index.css).

Kai: the 37 symbols of the Ministry's Kai, cut the way split-chinese-fonts.py cuts it (its licence allows no changes to
the glyphs). It has no tone marks, so those always come from the rounded files: Resource Han Rounded TW, 37 symbols and
the four marks. That source (OFL, 7 MB a weight) is not in the repo: download RHR-TW-0.990.7z from
github.com/CyanoHao/Resource-Han-Rounded/releases and pass the folder with ResourceHanRoundedTW-{Medium,Bold}.ttf.

Run: python3 scripts/fonts/zhuyin-fonts.py <folder>
"""
import importlib.util, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('split', os.path.join(HERE, 'split-chinese-fonts.py'))
split = importlib.util.module_from_spec(spec)
spec.loader.exec_module(split)

SYMBOLS = list(range(0x3105, 0x312A))
MARKS = [0x02CA, 0x02C7, 0x02CB, 0x02D9]


def write(name, source, cps):
    with open(source, 'rb') as fh:
        data = split.make_slice(fh.read(), cps)
    with open(os.path.join(split.OUT, name), 'wb') as fh:
        fh.write(data)
    print(name, len(data), 'bytes')


if __name__ == '__main__':
    rounded = sys.argv[1]
    write('zhuyin-kai.woff2', os.path.join(split.SRC, 'edukai.woff2'), SYMBOLS)
    write('zhuyin-500.woff2', os.path.join(rounded, 'ResourceHanRoundedTW-Medium.ttf'), SYMBOLS + MARKS)
    write('zhuyin-700.woff2', os.path.join(rounded, 'ResourceHanRoundedTW-Bold.ttf'), SYMBOLS + MARKS)
