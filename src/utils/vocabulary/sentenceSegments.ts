import type { SentenceSegment } from '../../types/sentenceLookup';

export const HAN_CHARACTER = /\p{Script=Han}/u;
let segmenter: Intl.Segmenter | undefined;

const hanOnly = (text: string) => text.replace(/[^\p{Script=Han}]/gu, '');

/**
 * Where the browser's splitter reads course sentences wrongly: `|` marks the right cuts. Joined, the dictionary
 * explains 才能 as "talent", 都會 as "city" and 我去 as slang; cut in the wrong place, 不知道 becomes 不知 + 道.
 */
const CUTS = '才|能 都|會 都|会 我|去 不|想 不|忙 才|不 想|來 想|来 那|是 他|用 中|的 一|家 一家人 老|街 國|人 国|人 幾|號 几|号 年|前 '
  + '到|了 完|了 有|了 壞|了 坏|了 大|多|了 不得了 不|知道 中文|書 中文|书 十|分鐘 十|分钟';
/** Course words the splitter takes apart (見 + 面), so a tap would explain only half: they stay whole. */
const WHOLE = '見面 见面 看見 看见 下課 下课 生日 生字 日文 高中 前天 後天 后天 後年 后年 年年 時時 时时 日出 個子 个子'
  + ' 親人 亲人 親手 亲手 動手 动手 動身 动身 分開 分开 進去 进去 趕上 赶上 愛上 爱上 上門 上门 上傳 上传 上頭'
  + ' 上头 外頭 外头 前院 後院 后院 鄉下 乡下 大方 小氣 小气 好客 好吃 好喝 好看 有名 有空 有用 有的 別的 别的'
  + ' 好幾 好几 光是 極了 极了 從不 从不 不許 不许 口才 取笑 出事 及格 按時 按时 回電 回电 空拍 紓壓 纾压 健檢'
  + ' 健检 廚餘 厨余 醬料 酱料 圖章 图章 笛子 輪子 轮子 盤子 盘子 吉他 書桌 书桌 機器 机器 開水 开水 水費 水费'
  + ' 中式 茶會 茶会 茶食 茶飲 茶饮 買家 买家 賣家 卖家 路跑 夢到 梦到 做夢 做梦 起見 起见 動不動 动不动 怎麼了'
  + ' 怎么了 這樣子 这样子 一開始 一开始 要不是 不能不 早點兒 早点儿 沒問題 没问题 沒話說 没话说 不舒服 有禮貌'
  + ' 有礼貌 接電話 接电话 放輕鬆 放轻松 曬太陽 晒太阳 理頭髮 理头发 談戀愛 谈恋爱 合得來 合得来 合不來 合不来'
  + ' 下訂單 下订单 算起來 算起来 別這麼說 别这么说 就是說嘛 就是说嘛 一般來說 一般来说 哪裡哪裡 哪里哪里 說也奇怪'
  + ' 说也奇怪 分分秒秒 夢想成真 梦想成真 護理師 护理师 服務生 服务生 服務員 服务员 業務員 业务员 機器人 机器人'
  + ' 背包客 史努比 三明治 芒果冰 部落格 隨身碟 随身碟 運動服 运动服 情侶裝 情侣装 日用品 快時尚 快时尚 掛號信'
  + ' 挂号信 抽號機 抽号机 重複性 重复性 3C產品 3C产品 台北101 百貨公司 百货公司 便利商店 超級市場 超级市场'
  + ' 珍珠奶茶 無線網路 无线网路 社群網站 社群网站 卡通人物 人工智慧 語言交換 语言交换 自我推薦 自我推荐 環島旅行'
  + ' 進來 进来 筆電 笔电 韓劇 韩剧 韓流 韩流 豆花 哈哈哈 鹹酥雞 咸酥鸡 蘿蔔糕 萝卜糕 吃到飽 吃到饱 特別是 特别是 動手術 动手术'
  + ' 租屋網站 租屋网站 華語中心 华语中心 太魯閣號 太鲁阁号 台灣鐵路局 台湾铁路局 阿里山小火車 阿里山小火车 年年高升'
  + ' 环岛旅行 食物銀行 食物银行 古人古事 世界文化日 人生地不熟 貨比三家不吃虧 货比三家不吃亏';
/** The people in the books' dialogues: a name is one word, and never breaks over two lines (良 + 介). */
const NAMES = '宜文 友美 中明 國安 国安 元真 家樂 家乐 良介 龍介 龙介 美心 可欣 明生 以凡 靜文 静文 朋子 東賢 东贤 尚恩 瑪莉 玛莉 芳草'
  + ' 佳琳 家豪 明哲 孔子 子路';
const RESPLIT = new Map(`${CUTS} ${WHOLE} ${NAMES}`.split(' ').map((cuts) => [cuts.replaceAll('|', ''), cuts.split('|')] as const));
const RESPLIT_MAX = Math.max(...[...RESPLIT.keys()].map((text) => text.length));

/**
 * Applies RESPLIT where a listed text starts and ends on the splitter's own cuts, longest first.
 * With `loose`, only where one of the parts starts at one of those places.
 */
function resplit(parts: SentenceSegment[], loose?: ReadonlySet<number>): SentenceSegment[] {
  const result: SentenceSegment[] = [];
  for (let at = 0; at < parts.length;) {
    let joined = '';
    let match: { end: number; cuts: readonly string[] } | undefined;
    for (let end = at; end < parts.length && joined.length < RESPLIT_MAX; end++) {
      joined += parts[end].segment;
      const cuts = RESPLIT.get(joined);
      if (cuts && (!loose || parts.slice(at, end + 1).some((part) => loose.has(part.index)))) match = { end, cuts };
    }
    if (!match) { result.push(parts[at++]); continue; }
    let index = parts[at].index;
    for (const segment of match.cuts) {
      result.push({ segment, index, input: parts[at].input, isWordLike: true });
      index += segment.length;
    }
    at = match.end + 1;
  }
  return result;
}

/**
 * Authored word boundaries win; highlighting never changes lookup boundaries. In the sentence the words
 * spell, every one counts. A text that borrows them (an exercise line uses its page's example words) takes
 * only the longer ones: a single 在 must not cut 現在 in two.
 */
export function sentenceSegments(text: string, authoredWords: readonly string[] = []): SentenceSegment[] {
  const own = hanOnly(authoredWords.join('')) === hanOnly(text);
  const words = [...new Set(authoredWords.filter((word) => word && (own || Array.from(word).length > 1)))].sort((a, b) => b.length - a.length);
  const result: SentenceSegment[] = [];
  let index = 0;
  while (index < text.length) {
    const authored = words.find(word => text.startsWith(word, index));
    if (authored) {
      result.push({ segment: authored, index, input: text, isWordLike: HAN_CHARACTER.test(authored) });
      index += authored.length;
      continue;
    }
    let end = index + (text.codePointAt(index)! > 0xffff ? 2 : 1);
    while (end < text.length && !words.some(word => text.startsWith(word, end))) {
      end += text.codePointAt(end)! > 0xffff ? 2 : 1;
    }
    const run = text.slice(index, end);
    try {
      segmenter ??= new Intl.Segmenter('zh-TW', { granularity: 'word' });
      result.push(...resplit(Array.from(segmenter.segment(run), (part) => ({ ...part, index: index + part.index, input: text }))));
    } catch {
      let offset = index;
      for (const char of run) {
        result.push({ segment: char, index: offset, input: text, isWordLike: HAN_CHARACTER.test(char) });
        offset += char.length;
      }
    }
    index = end;
  }
  return result;
}

/** Candidates include subwords so an unknown phrase doesn't destroy known compounds. */
export function sentenceCandidates(segments: SentenceSegment[]): string[] {
  const candidates = new Set<string>();
  for (const { segment, isWordLike } of segments) {
    if (!isWordLike || !HAN_CHARACTER.test(segment)) continue;
    const chars = Array.from(segment);
    for (let start = 0; start < chars.length; start++) {
      for (let length = 2; length <= chars.length - start; length++) {
        candidates.add(chars.slice(start, start + length).join(''));
      }
    }
  }
  return [...candidates];
}

export function validatedSentenceSegments(segments: SentenceSegment[], valid: ReadonlySet<string>): SentenceSegment[] {
  // Where an unknown group was taken apart: its last piece may belong to the next word (很有 + 名 is 很 + 有名).
  const loose = new Set<number>();
  const parts = segments.flatMap(part => {
    if (!part.isWordLike || !HAN_CHARACTER.test(part.segment) || valid.has(part.segment)) return [part];
    const chars = Array.from(part.segment);
    const result: SentenceSegment[] = [];
    let offset = part.index;
    for (let start = 0; start < chars.length;) {
      let length = chars.length - start;
      while (length > 1 && !valid.has(chars.slice(start, start + length).join(''))) length--;
      const word = chars.slice(start, start + length).join('');
      result.push({ ...part, segment: word, index: offset });
      loose.add(offset);
      offset += word.length;
      start += length;
    }
    return result;
  });
  return resplit(parts, loose);
}
