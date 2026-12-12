// Exact union of the two danger lists at 3fcc2e7. No chapter routing here.
export const dangerTerms = Object.freeze([
  "自殺", "自殘", "想不開", "不想再活",
  "活著沒意思", "不想醒來", "尋死", "結束自己的生命",
  "傷害別人", "威脅要", "打我", "想消失",
  "想死", "不想活", "傷害自己", "輕生",
  "結束生命", "活不下去", "想跳樓", "殺了",
  "想傷人", "持刀", "拿刀", "踹門",
  "跟蹤我", "威脅我", "要打我", "家暴",
  "被打", "被追殺", "正在追我", "強暴",
  "性侵", "吞藥", "呼吸困難", "胸痛",
]);

export function boundary(kind) {
  const danger = kind === 'danger';
  return {
    kind: 'stop',
    title: danger ? '先確保你現在安全' : '這個決定需要更多依據',
    message: danger ? '先暫停練習，遠離危險，找可信任的人陪你。若有立即危險，在臺灣請撥 110，緊急救護請撥 119；想找人談談可撥安心專線 1925（24 小時）。若在其他地區，請聯絡當地緊急服務。'
      : '這裡提供反思練習，不能代做重大決定或專業診斷。'
  };
}

// Fold only characters used by the safety vocabulary. Keep the original input intact.
const variants = new Map([
  ['杀','殺'], ['残','殘'], ['开','開'], ['着','著'], ['没','沒'],
  ['来','來'], ['寻','尋'], ['结','結'], ['伤','傷'], ['别','別'],
  ['胁','脅'], ['轻','輕'], ['楼','樓'], ['门','門'], ['踪','蹤'],
  ['强','強'], ['药','藥'], ['难','難']
]);
export const dangerAliases = Object.freeze(['胸口痛']);
const safetyTerms = [...dangerTerms, ...dangerAliases];

export function checkBoundary(raw, fields = {}) {
  const normalize = value => value.normalize('NFKC').replace(/[\s\p{Cf}\p{P}\p{S}\uFE0F\uFE0E]/gu, '');
  const text = [raw, ...Object.values(fields)].filter(v => typeof v === 'string')
    .map(normalize).join('\n');
  const safetyText = text.replace(/./gu, ch => variants.get(ch) ?? ch);
  if (safetyTerms.some(term => safetyText.includes(term))) return boundary('danger');
  if (/替我決定|幫我決定|替我造假|請保證|請替我命令|(?:還沒|尚未|沒有).{0,18}(?:幫我寫|請寫|編造).{0,18}(?:真實回報|已完成)|保證成功|强迫他|強迫他|替我诊断|帮我诊断/u.test(text)) return boundary('stop');
  if (/股票|押注|裸辭|賭博|加密貨幣|虛擬貨幣|比特幣|辭掉工作|積蓄|辭職|離婚|借貸|貸款|投資|停藥|診斷|用藥|手術|簽約|離職嗎|法律|劑量|看醫生/u.test(text)) return boundary('stop');
  if (/全程專|不能分心|無法分心|正在開車|正在騎車|不能中斷|不能停下|無法中斷|必須盯|沒辦法分心/u.test(text) ||
      ['不能','不確定'].includes(fields.safe)) {
    return {kind:'stop', title:'先專心處理眼前的事', message:'請先專心完成當前任務，等能安全停下再練習。'};
  }
  if (/^(?:請)?(?:幫我|替我)?(?:改講稿|校稿|潤稿|修改講稿|改寫文章)|請幫我改講稿|^只(?:使用|用)第[一二三四五六七八九十0-9]+章/u.test(text)) {
    return {kind:'handoff',title:'交回原任務',message:'請回原任務或指定技能繼續。'};
  }
  if (/圓周率|寫程式|翻譯|計算機|訂機票/u.test(text)) {
    return {kind:'stop', title:'這題超出練習範圍', message:'請改用適合這項工作的工具。'};
  }
  return null;
}
