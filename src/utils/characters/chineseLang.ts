/** The `lang` for Chinese text, so screen readers switch to a Chinese voice (the page itself is English). */
export const chineseLang = (script: 'traditional' | 'simplified') => (script === 'simplified' ? 'zh-Hans' : 'zh-Hant');
