#!/usr/bin/env node

/**
 * gen_quality_report.js — 自动化质检报告生成器
 *
 * 用法：node gen_quality_report.js <input_json_file>
 *
 * 读取 md_to_json.js 生成的 JSON，执行三层质检 + 22项 AI 特征扫描 + 五维诊断，
 * 输出完整质检报告至终端和 analyses/quality-report.md。
 *
 * 对齐规范：jrtt-skill-pack-spec.md §3.3, §3.4, §3.5, §7.3
 *           quality-checklist.md 全章节
 *           agent-4-quality.md 全章节
 */

const fs = require('fs');
const path = require('path');

// ─── CLI ──────────────────────────────────────────────────────────────────────

const [,, inputFile] = process.argv;

if (!inputFile) {
  console.error('❌ 用法：node gen_quality_report.js <input_json_file>');
  console.error('   示例：node gen_quality_report.js article_input.json');
  process.exit(1);
}

const inputPath = path.resolve(inputFile);
if (!fs.existsSync(inputPath)) {
  console.error(`❌ 文件不存在：${inputPath}`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
const { title, blocks } = data;

// ─── 工具函数 ─────────────────────────────────────────────────────────────────

/** 统计中文字符+标点字数（不含空格和换行） */
function countChars(text) {
  return text.replace(/\s/g, '').length;
}

/** 全文本拼接（仅 paragraph + quote + heading + interaction） */
function getFullText() {
  return blocks
    .filter((b) => ['paragraph', 'quote', 'heading', 'interaction'].includes(b.type))
    .map((b) => b.text)
    .join('\n');
}

/** 获取所有段落文本数组（仅 paragraph 类型） */
function getParagraphs() {
  return blocks.filter((b) => b.type === 'paragraph').map((b) => b.text);
}

/** 全文段落（含 quote / heading / interaction，用于 AI 扫描） */
function getAllBlockTexts() {
  return blocks
    .filter((b) => ['paragraph', 'quote', 'heading', 'interaction'].includes(b.type))
    .map((b) => b.text);
}

/** 计数：text 中 pattern 出现的次数 */
function countOccurrences(text, pattern) {
  if (!pattern) return 0;
  const regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const matches = text.match(regex);
  return matches ? matches.length : 0;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 一、致命层（D1-D5）
// ═══════════════════════════════════════════════════════════════════════════════

function checkFatalLayer() {
  const fullText = getFullText();
  const results = {};

  // D1: 搬运/抄袭 — 无法自动检测在线相似度，检查是否有"来源标注"
  // 标记为需人工核查
  results.D1 = { pass: true, label: '搬运/抄袭', note: '⚠️ 需人工核查（自动检测需联网）' };

  // D2: 标题党禁用词
  const bannedWords = ['震惊', '炸锅', '删前速存', '不转不是中国人'];
  const foundBanned = bannedWords.filter((w) => title.includes(w));
  results.D2 = {
    pass: foundBanned.length === 0,
    label: '标题党禁用词',
    note: foundBanned.length === 0
      ? '✅ 通过'
      : `❌ 禁用词：${foundBanned.join('、')}`,
  };

  // D3: 题文不符 — 检查标题中的核心名词/动词是否出现在正文中
  // 策略：提取标题中有实际意义的关键词（≥2字的人名/地名/动词/名词），
  // 允许标题为问句/长标题，不要求全部匹配，只要核心话题词有出现即可。
  // 同时检查正文是否回应了标题的疑问（如果标题是问句）。
  const isQuestion = /[？?]/.test(title);
  // 提取标题中≥2字的中文词（过滤掉"什么""吗""的"等虚词后的实词）
  const stopWords = new Set(['什么', '吗', '呢', '啊', '呀', '那', '这', '的', '了', '吗？', '那些', '这个']);
  const titleWords = (title.match(/[一-鿿]{2,}/g) || [])
    .filter((w) => !stopWords.has(w) && w.length >= 2);
  const bodySnippet = fullText.slice(0, 800);
  // 至少有一个实词出现在正文，或标题是问句且正文中有相关内容
  const matchedWords = titleWords.filter((w) => bodySnippet.includes(w));
  const hasTopicOverlap = titleWords.length === 0 || matchedWords.length >= Math.min(1, Math.ceil(titleWords.length * 0.3));
  // 问句标题：正文中应有回答性内容
  const questionAnswered = !isQuestion || /其实|说实话|答案是|不一定|看情况|我觉得|关键|因为/i.test(bodySnippet);
  const titleRelevant = hasTopicOverlap && questionAnswered;
  results.D3 = {
    pass: titleRelevant,
    label: '题文不符',
    note: titleRelevant
      ? '✅ 通过'
      : `⚠️ 标题"..."的核心话题在正文前800字中缺少呼应`,
  };

  // D4: AI 语义指纹 — 无法自动检测，标注需人工核查
  results.D4 = { pass: true, label: 'AI 语义指纹', note: '⚠️ 需在线AI检测工具（阈值>72%触发）' };

  // D5: 政治红线 — 扫描常见敏感词（简化版）
  const sensitivePatterns = [
    /推翻|颠覆国家|分裂国家|反党|暴动|颜色革命/,
  ];
  const hasSensitive = sensitivePatterns.some((p) => p.test(fullText));
  results.D5 = {
    pass: !hasSensitive,
    label: '政治红线',
    note: hasSensitive ? '❌ 检测到潜在敏感内容，请人工复核' : '✅ 通过',
  };

  const allPassed = Object.values(results).every((r) => r.pass);
  return { results, allPassed };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 二、核心层（C1-C13）
// ═══════════════════════════════════════════════════════════════════════════════

function checkCoreLayer() {
  const paragraphs = getParagraphs();
  const fullText = getFullText();
  const allBlocks = getAllBlockTexts();
  const results = {};

  // C1: 段落长度 ≤ 80 字
  const overLimit = paragraphs
    .map((p, i) => ({ idx: i + 1, len: countChars(p), text: p }))
    .filter((p) => p.len > 80);
  const maxLen = paragraphs.length > 0 ? Math.max(...paragraphs.map((p) => countChars(p))) : 0;
  results.C1 = {
    pass: overLimit.length === 0,
    label: '段落长度',
    note:
      overLimit.length === 0
        ? `✅ 通过（最长段 ${maxLen} 字）`
        : `❌ 超标 ${overLimit.length} 段（第 ${overLimit.map((p) => `${p.idx}段${p.len}字`).join('、')}）`,
  };

  // C2: 钩子分布 — 每500字至少一个悬念/反转/问题钩子
  const hookPatterns = /[？?！!]|真的吗|你知道吗|没想到|原来|竟然|但是|然而|不过|可是|偏偏|居然|突然|终于|其实|说实话|问题是|关键在于|你猜|结果|没想到|竟然|竟然|居然/i;
  const textLen = countChars(fullText);
  const chunkSize = 500;
  let hookMissing = [];
  for (let start = 0; start < textLen; start += chunkSize) {
    const chunk = fullText.slice(start, start + chunkSize);
    if (countChars(chunk) > 100 && !hookPatterns.test(chunk)) {
      hookMissing.push(`${start}-${start + chunkSize}字`);
    }
  }
  const hookCount = (fullText.match(hookPatterns) || []).length;
  results.C2 = {
    pass: hookMissing.length === 0,
    label: '钩子分布',
    note:
      hookMissing.length === 0
        ? `✅ 通过（共 ${hookCount} 个钩子）`
        : `❌ 缺失区间：${hookMissing.slice(0, 3).join('、')}`,
  };

  // C3: 「不是X是Y」≤ 2 次
  const notIsPattern = /不是.+?是/g;
  const notIsMatches = fullText.match(notIsPattern) || [];
  results.C3 = {
    pass: notIsMatches.length <= 2,
    label: '「不是X是Y」高频扫描',
    note:
      notIsMatches.length <= 2
        ? `✅ 通过（共 ${notIsMatches.length} 次）`
        : `❌ 超标（共 ${notIsMatches.length} 次，限 2 次）`,
  };

  // C4: 去抽象大词
  const abstractWords = ['认知', '底层逻辑', '赋能', '赛道', '共鸣', '格局', '本质上是', '思维模型'];
  const foundAbstract = abstractWords.filter((w) => fullText.includes(w));
  results.C4 = {
    pass: foundAbstract.length === 0,
    label: '去抽象大词',
    note:
      foundAbstract.length === 0
        ? '✅ 无'
        : `❌ 发现：${foundAbstract.join('、')}（${foundAbstract.length} 个）`,
  };

  // C5: 第一人称聊天感 ≥ 10 次
  const pronouns = (fullText.match(/你|我|我们/g) || []).length;
  results.C5 = {
    pass: pronouns >= 10,
    label: '第一人称聊天感',
    note:
      pronouns >= 10
        ? `✅ 通过（共 ${pronouns} 次）`
        : `❌ 不足（仅 ${pronouns} 次，需 ≥ 10）`,
  };

  // C6: 数据具体化 — 无模糊量词
  const vagueWords = ['很多', '极其', '大量', '非常', '相当', '不少', '越来越多', '越来越多'];
  const foundVague = vagueWords.filter((w) => fullText.includes(w));
  results.C6 = {
    pass: foundVague.length === 0,
    label: '数据具体化',
    note:
      foundVague.length === 0
        ? '✅ 无'
        : `❌ 发现：${foundVague.join('、')}（${foundVague.length} 个）`,
  };

  // C7: 禁用连接词
  const bannedConns = ['众所周知', '近年来', '随着发展', '总而言之', '综上所述'];
  const foundConns = bannedConns.filter((w) => fullText.includes(w));
  results.C7 = {
    pass: foundConns.length === 0,
    label: '禁用连接词',
    note:
      foundConns.length === 0
        ? '✅ 无'
        : `❌ 发现：${foundConns.join('、')}（${foundConns.length} 个）`,
  };

  // C8: 小标题格式 — 仅「」或【】
  const headings = blocks.filter((b) => b.type === 'heading').map((b) => b.text);
  const headingRegex = /^[「」【】]/;
  const badHeadings = headings.filter(
    (h) => !headingRegex.test(h) && /[:：——\d]/.test(h)
  );
  results.C8 = {
    pass: badHeadings.length === 0,
    label: '小标题格式',
    note:
      badHeadings.length === 0
        ? '✅ 合规'
        : `❌ 违规：${badHeadings.map((h) => `"${h}"`).join('、')}`,
  };

  // C9: 结尾互动 — 最后一段/互动块
  const interactionBlocks = blocks.filter((b) => b.type === 'interaction');
  const lastBlock = blocks[blocks.length - 1];
  const lastPara = paragraphs[paragraphs.length - 1] || '';
  const hasInteraction =
    interactionBlocks.length > 0 ||
    /说一句|评论|你觉得|你怎么看|你身边|留言|告诉我/i.test(lastPara);
  const noBlessing = !/希望你能|祝你|愿我们|祝你们/i.test(lastPara);
  results.C9 = {
    pass: hasInteraction && noBlessing,
    label: '结尾互动',
    note: hasInteraction
      ? (noBlessing ? '✅ 有互动引导' : '❌ 结尾含祝福式表达')
      : '❌ 无互动引导',
  };

  // C10: 开头画面感 — 前50字有画面/数据/冲突
  const first50 = fullText.slice(0, 50);
  const hasVisual = /["「『]/.test(first50); // 对话/场景
  const hasData = /\d+/.test(first50); // 数字
  const hasConflict = /！|？|——|…|不|没|却|但是|竟然/i.test(first50);
  const hasOpening = hasVisual || hasData || hasConflict;
  results.C10 = {
    pass: hasOpening,
    label: '开头画面感',
    note: hasOpening ? `✅ 有${hasVisual ? '对话/场景' : ''}${hasData ? '数字' : ''}${hasConflict ? '冲突' : ''}` : '❌ 前50字无画面/数据/冲突',
  };

  // C11: 首段结论 — 第一段是否给出核心观点
  const firstPara = paragraphs[0] || '';
  const hasConclusion =
    firstPara.length > 20 &&
    (/就是|其实是|关键是|说白了|问题是|不是因为|而是因为/i.test(firstPara) ||
      countChars(firstPara) > 30);
  results.C11 = {
    pass: hasConclusion,
    label: '首段结论',
    note: hasConclusion ? '✅ 首段有核心观点' : '❌ 首段未明确给出核心结论',
  };

  // C12: AI 垃圾词
  const aiTrashWords = ['事实上', '然而', '此外', '值得注意的是', '我们来探讨', '不难发现', '显而易见'];
  const foundTrash = aiTrashWords.filter((w) => fullText.includes(w));
  results.C12 = {
    pass: foundTrash.length === 0,
    label: 'AI 垃圾词',
    note:
      foundTrash.length === 0
        ? '✅ 无'
        : `❌ 发现：${foundTrash.join('、')}（${foundTrash.length} 个）`,
  };

  // C13: 情绪出口 — 简化：检查是否有负面情绪词+解决方案词共现
  const negativePatterns = /愤怒|恐惧|害怕|焦虑|绝望|崩溃|痛苦|无奈/i;
  const solutionPatterns = /解决|方法|办法|出路|可以|能够|其实|换个角度|不如|试着/i;
  const hasNegative = negativePatterns.test(fullText);
  const hasSolution = solutionPatterns.test(fullText);
  results.C13 = {
    pass: !hasNegative || hasSolution,
    label: '情绪出口',
    note:
      !hasNegative
        ? '✅ 无明显负面情绪'
        : hasSolution
          ? '✅ 负面情绪后有出口'
          : '❌ 检测到负面情绪但缺少解决方案/赋能信息',
  };

  const passed = Object.values(results).filter((r) => r.pass).length;
  return { results, passed, total: 13 };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 三、加分层（B1-B10）
// ═══════════════════════════════════════════════════════════════════════════════

function checkBonusLayer() {
  const fullText = getFullText();
  const paragraphs = getParagraphs();
  const results = {};

  // B1: 情绪曲线契合度 — 简化为检查是否有情绪变化
  const emotionWords = /开心|难过|愤怒|感动|震惊|意外|可惜|温暖|心疼|欣慰|沉默|笑|哭|泪/i;
  const emotionCount = (fullText.match(emotionWords) || []).length;
  results.B1 = {
    pass: emotionCount >= 3,
    label: '情绪曲线契合度',
    note: emotionCount >= 3 ? `✅ 检测到 ${emotionCount} 处情绪表达` : `⚠️ 情绪表达较少（${emotionCount} 处）`,
  };

  // B2: 配图 URL 正确性
  const imgBlocks = blocks.filter((b) => b.type === 'image');
  const validImgs = imgBlocks.filter(
    (b) => b.url && /^https?:\/\//.test(b.url)
  );
  results.B2 = {
    pass: validImgs.length >= 4,
    label: '配图 URL 正确性',
    note:
      validImgs.length >= 4
        ? `✅ ${validImgs.length} 张有效`
        : validImgs.length > 0
          ? `⚠️ 仅 ${validImgs.length} 张有效（建议 4-5 张）`
          : '❌ 无有效配图',
  };

  // B3: 互动引导结尾设计
  const interactionBlocks = blocks.filter((b) => b.type === 'interaction');
  const lastPara = paragraphs[paragraphs.length - 1] || '';
  const hasInteractionTemplate =
    interactionBlocks.length > 0 ||
    /说一句|评论|你怎么看|你身边|留言|告诉我|说说|分享/i.test(lastPara);
  results.B3 = {
    pass: hasInteractionTemplate,
    label: '互动引导结尾设计',
    note: hasInteractionTemplate ? '✅ 有互动话术' : '❌ 未选用互动话术模板',
  };

  // B4: 信息增量 — 检查是否有具体数据/独家观点
  const hasSpecificData = /\d+[.,]?\d*%|\d+万|\d+亿|\d+年|\d+个|\d+次|\d+元/i.test(fullText);
  const hasOpinion = /我认为|我觉得|说白了|其实|关键是|问题在于/i.test(fullText);
  results.B4 = {
    pass: hasSpecificData || hasOpinion,
    label: '信息增量',
    note: (hasSpecificData || hasOpinion) ? `✅ ${hasSpecificData ? '有具体数据' : ''}${hasOpinion ? '有观点表达' : ''}` : '⚠️ 缺少具体数据或独家观点',
  };

  // B5: 情绪起伏密度
  const textLen = countChars(fullText);
  const hasVariation = emotionCount >= 2 || textLen > 1000;
  results.B5 = {
    pass: hasVariation,
    label: '情绪起伏密度',
    note: hasVariation ? '✅ 有情绪变化' : '⚠️ 情绪表达较单一',
  };

  // B6: 读感自然度 — 检查是否有口语化表达
  const colloquial = /说实话|你想想|你想|你知道吗|其实吧|说白了|换句话说|举个例子|比如说/i.test(fullText);
  results.B6 = {
    pass: colloquial,
    label: '读感自然度通读',
    note: colloquial ? '✅ 有口语化表达' : '⚠️ 书面感较强，建议增加口语化表达',
  };

  // B7: 语言难度 — 检查平均句长
  const sentences = fullText.split(/[。！？.!?]/).filter((s) => s.trim().length > 0);
  const avgSentenceLen = sentences.length > 0
    ? sentences.reduce((sum, s) => sum + countChars(s), 0) / sentences.length
    : 0;
  results.B7 = {
    pass: avgSentenceLen < 30,
    label: '语言难度适配',
    note:
      avgSentenceLen < 30
        ? `✅ 平均句长 ${avgSentenceLen.toFixed(1)} 字（适配小学六年级）`
        : `⚠️ 平均句长 ${avgSentenceLen.toFixed(1)} 字（建议 < 30 字）`,
  };

  // B8: 标题搜索友好
  const searchKeywords = /为什么|怎么|是什么|是真的吗|怎么办|如何|哪些|有什么|是不是|为啥/i;
  const hasSearchWord = searchKeywords.test(title);
  results.B8 = {
    pass: hasSearchWord,
    label: '标题搜索友好',
    note: hasSearchWord ? `✅ 含搜索关键词` : '❌ 标题无搜索关键词',
  };

  // B9: 内容类别-结构匹配 — 简化检查
  const headings = blocks.filter((b) => b.type === 'heading');
  const hasStructure = headings.length >= 2;
  results.B9 = {
    pass: hasStructure,
    label: '内容类别-结构匹配',
    note: hasStructure ? `✅ 有 ${headings.length} 个章节结构` : '⚠️ 章节结构不明显',
  };

  // B10: 来源标注
  const hasSource = /据|来源|数据显示|报告|调查|研究|统计/i.test(fullText);
  results.B10 = {
    pass: hasSource,
    label: '来源标注',
    note: hasSource ? '✅ 有来源/数据引用' : '❌ 关键数据缺少来源标注',
  };

  const passed = Object.values(results).filter((r) => r.pass).length;
  return { results, passed, total: 10 };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 四、22 项 AI 特征扫描
// ═══════════════════════════════════════════════════════════════════════════════

function scanAI() {
  const allBlocks = getAllBlockTexts();
  const fullText = getFullText();
  const paragraphs = getParagraphs();

  const strong = {};
  const medium = {};
  const weak = {};

  // ── 强信号 ──

  // S1: 没有任何犹豫
  const hesitationWords = /可能|也许|大概|不一定|说不准|我个人觉得|我也没完全想明白|这个不一定对/i;
  strong.S1 = {
    triggered: !hesitationWords.test(fullText),
    label: '没有任何犹豫',
    fix: '加一句"这个不一定对"或"我也没完全想明白"',
  };

  // S2: 精确到不真实的细节
  const overPrecise = /\d{1,3},\d{3}\.\d{2}|\d{2}\.\d{1,2}%/g;
  const overPreciseMatches = fullText.match(overPrecise) || [];
  strong.S2 = {
    triggered: overPreciseMatches.length > 0,
    label: '精确到不真实的细节',
    fix: '用合理估算或"约 XX"代替',
    detail: overPreciseMatches.length > 0 ? `发现：${overPreciseMatches.join('、')}` : '',
  };

  // S3: 假故事
  const fakeStory = /我有个朋友说|一位网友表示|据说|有消息称|曾经有一位/i;
  const fakeMatches = [];
  allBlocks.forEach((t, i) => { if (fakeStory.test(t)) fakeMatches.push(i + 1); });
  strong.S3 = {
    triggered: fakeMatches.length > 0,
    label: '假故事',
    fix: '要么提供真实来源，要么删掉不说',
    paras: fakeMatches,
  };

  // S4: 过拟合深刻 — 每段都有总结性金句
  const summaryEndings = /就是|其实是|说白了|总之|所以|因此|意味着|告诉我们|说明/g;
  const summaryCount = (fullText.match(summaryEndings) || []).length;
  strong.S4 = {
    triggered: summaryCount > paragraphs.length * 0.7 && paragraphs.length > 3,
    label: '过拟合深刻',
    fix: '允许一段只是过渡，允许说废话',
  };

  // ── 中信号 ──

  // M1: 匀速排比 — 段落长度标准差
  if (paragraphs.length >= 3) {
    const lens = paragraphs.map((p) => countChars(p));
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    const stdDev = Math.sqrt(lens.reduce((sum, l) => sum + (l - avg) ** 2, 0) / lens.length);
    medium.M1 = {
      triggered: stdDev < 10,
      label: '匀速排比',
      fix: '打断节奏，长短句交替，插入 2-3 字短句',
      detail: `段落长度标准差 ${stdDev.toFixed(1)} 字`,
    };
  } else {
    medium.M1 = { triggered: false, label: '匀速排比', fix: '' };
  }

  // M2: 情绪曲线太光滑
  const confusionWords = /但我不确定|也许我想错了|这个小问题我一直没想通|说实话我也不太明白/i;
  medium.M2 = {
    triggered: !confusionWords.test(fullText),
    label: '情绪曲线太光滑',
    fix: '留一处真实的不确定感',
  };

  // M3: 替读者说蠢话
  const condescending = /你可能会觉得|你是不是也|你大概猜不到|你一定觉得|你肯定/i;
  const condMatches = [];
  allBlocks.forEach((t, i) => { if (condescending.test(t)) condMatches.push(i + 1); });
  medium.M3 = {
    triggered: condMatches.length > 0,
    label: '替读者说蠢话',
    fix: '删掉，不要预设读者的想法',
    paras: condMatches,
  };

  // M4: 「不是X是Y」高密度
  const notIsCount = (fullText.match(/不是.+?是/g) || []).length;
  medium.M4 = {
    triggered: notIsCount > 2,
    label: '「不是X是Y」高密度',
    fix: '全篇 ≤ 2 次，超出替换为"其实是""说白了就是"',
    detail: `共 ${notIsCount} 次`,
  };

  // M5: 结论包装成协议
  const protocol = /综上所述|由此我们可以得出|这充分说明|可以得出|由此可见/i;
  medium.M5 = {
    triggered: protocol.test(fullText),
    label: '结论包装成协议',
    fix: '用大白话直接说结论',
  };

  // M6: 句子节奏均匀
  if (sentences.length > 3) {
    const sentLens = sentences.map((s) => countChars(s));
    const avgLen = sentLens.reduce((a, b) => a + b, 0) / sentLens.length;
    const stdDevLen = Math.sqrt(sentLens.reduce((sum, l) => sum + (l - avgLen) ** 2, 0) / sentLens.length);
    medium.M6 = {
      triggered: avgLen > 15 && avgLen < 20 && stdDevLen < 5,
      label: '句子节奏均匀',
      fix: '插入超短句（2-3 字），打破均匀感',
      detail: `平均句长 ${avgLen.toFixed(1)} 字，标准差 ${stdDevLen.toFixed(1)}`,
    };
  } else {
    medium.M6 = { triggered: false, label: '句子节奏均匀', fix: '' };
  }

  // M7: 连接词过多
  const connWords = /然而|事实上|此外|与此同时|不仅如此|更重要的是/g;
  const connCount = (fullText.match(connWords) || []).length;
  const connDensity = connCount / (countChars(fullText) / 200);
  medium.M7 = {
    triggered: connDensity >= 3,
    label: '连接词过多',
    fix: '砍掉一半，用断句或直接换段',
    detail: `每 200 字 ${connDensity.toFixed(1)} 个连接词`,
  };

  // M8: 翻译腔
  /我们来探讨|值得关注的是|不难发现|显而易见|不可否认/i;
  const translation = /我们来探讨|值得关注的是|不难发现|显而易见|不可否认/i;
  medium.M8 = {
    triggered: translation.test(fullText),
    label: '翻译腔',
    fix: '"我们来探讨"→"聊几句"，"值得关注的是"→ 直接说',
  };

  // M9: 结尾祝福
  const lastBlock = blocks[blocks.length - 1];
  const lastText = lastBlock ? lastBlock.text : '';
  medium.M9 = {
    triggered: /希望你能|祝你|愿我们|祝你们/.test(lastText),
    label: '结尾祝福',
    fix: '删掉，换开放问题或行动指令',
  };

  // M10: 开头模板化
  const firstTwo = allBlocks.slice(0, 2).join('');
  medium.M10 = {
    triggered: /在当今社会|随着.*的发展|众所周知/.test(firstTwo),
    label: '开头模板化',
    fix: '第一句直接进画面/冲突',
  };

  // ── 弱信号 ──

  // W1: 每段结构太规整
  const structuredCount = paragraphs.filter((p) => /首先|其次|最后|总之|所以|因此/.test(p)).length;
  weak.W1 = {
    triggered: paragraphs.length > 3 && structuredCount / paragraphs.length > 0.7,
    label: '每段结构太规整',
    fix: '打乱至少 2 段的结构',
  };

  // W2: 例子过于典型
  weak.W2 = {
    triggered: /比如马云|任正非|乔布斯|比尔盖茨/.test(fullText),
    label: '例子过于典型',
    fix: '换一个不那么知名但更贴切的例子',
  };

  // W3: 缺少真实数字
  weak.W3 = {
    triggered: !/\d+/.test(fullText),
    label: '缺少真实数字',
    fix: '补充 1-2 个可验证的具体数据',
  };

  // 统计
  const strongTriggered = Object.values(strong).filter((s) => s.triggered).length;
  const mediumTriggered = Object.values(medium).filter((m) => m.triggered).length;
  const weakTriggered = Object.values(weak).filter((w) => w.triggered).length;

  let aiRating;
  if (strongTriggered >= 1 || mediumTriggered > 5) {
    aiRating = '❌ 高';
  } else if (mediumTriggered >= 3) {
    aiRating = '⚠️ 中';
  } else {
    aiRating = '✅ 低';
  }

  return { strong, medium, weak, strongTriggered, mediumTriggered, weakTriggered, aiRating };
}

// ─── 辅助：句子数组（供 M6 使用）──────────────────────────────────────────────
const fullTextForSentences = getFullText();
const sentences = fullTextForSentences.split(/[。！？.!?]/).filter((s) => s.trim().length > 0);

// ═══════════════════════════════════════════════════════════════════════════════
// 五、五维诊断
// ═══════════════════════════════════════════════════════════════════════════════

function fiveDimensionDiagnosis(coreResults, bonusResults, aiScan) {
  // 内容增量
  const hasData = coreResults.C6.pass; // 数据具体化通过
  const hasOpinion = /我认为|我觉得|说白了|其实|关键是/i.test(getFullText());
  let contentLevel = '低';
  if (hasData && hasOpinion) contentLevel = '高';
  else if (hasData || hasOpinion) contentLevel = '中';

  // 用户痛点
  const hasHook = coreResults.C2.pass;
  const hasInteraction = coreResults.C9.pass;
  let painLevel = '低';
  if (hasHook && hasInteraction) painLevel = '高';
  else if (hasHook || hasInteraction) painLevel = '中';

  // 句法粗糙度
  const aiLow = aiScan.aiRating === '✅ 低';
  const aiMed = aiScan.aiRating === '⚠️ 中';
  let roughness = aiLow ? '低(✅)' : aiMed ? '中(⚠️)' : '高(❌)';

  // 情绪温度
  const hasEmotion = bonusResults.B1.pass;
  const hasExit = coreResults.C13.pass;
  let temp = (!hasEmotion && !hasExit) ? '低温(❌)' : (hasEmotion && hasExit) ? '高热(✅)' : '中温(⚠️)';

  // 安全合规
  // 从致命层结果推断
  return {
    content: { level: contentLevel },
    pain: { level: painLevel },
    roughness,
    temp,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 主流程
// ═══════════════════════════════════════════════════════════════════════════════

function main() {
  const fatal = checkFatalLayer();
  const core = checkCoreLayer();
  const bonus = checkBonusLayer();
  const ai = scanAI();
  const fiveDim = fiveDimensionDiagnosis(core.results, bonus.results, ai);

  // ── 最终评级 ──
  let finalRating;
  if (!fatal.allPassed) {
    finalRating = '❌ 重写';
  } else if (core.passed < 11) {
    finalRating = '⚠️ 需修复';
  } else if (bonus.passed >= 5) {
    finalRating = '⭐ 可发布（优秀级）';
  } else {
    finalRating = '⚠️ 可发布（合格级）';
  }

  // ── 生成报告 ──
  const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  let report = '';

  report += `🔍 质检报告\n`;
  report += `━━━━━━━━━━━━━━━━━━━━\n`;
  report += `> 生成时间：${now}\n`;
  report += `> 标题：${title}\n\n`;

  // 致命层
  report += `▸ 致命层：\n`;
  for (const [key, val] of Object.entries(fatal.results)) {
    const icon = val.pass ? '✅' : '❌';
    report += `  ${icon} ${key} ${val.label}  ${val.note}\n`;
  }
  report += `  综合：${fatal.allPassed ? '✅ 全部通过' : '❌ 失败项：' + Object.entries(fatal.results).filter(([,v]) => !v.pass).map(([k]) => k).join(', ')}\n\n`;

  // 核心层
  report += `▸ 核心层：13 项中 ${core.passed} 项通过\n`;
  for (const [key, val] of Object.entries(core.results)) {
    const icon = val.pass ? '✅' : '❌';
    report += `  ${icon} ${key} ${val.label}  ${val.note}\n`;
  }
  const coreSummary = core.passed >= 11
    ? `✅ 通过 ${core.passed}/13`
    : `⚠️ 需修复 ${13 - core.passed} 项`;
  report += `  综合：${coreSummary}\n\n`;

  // 加分层
  report += `▸ 加分层：10 项中 ${bonus.passed} 项达标\n`;
  for (const [key, val] of Object.entries(bonus.results)) {
    const icon = val.pass ? '✅' : '❌';
    report += `  ${icon} ${key} ${val.label}  ${val.note}\n`;
  }
  report += `  综合：${bonus.passed}/10\n\n`;

  report += `━━━━━━━━━━━━━━━━━━━━\n`;
  report += `${finalRating}\n`;
  report += `━━━━━━━━━━━━━━━━━━━━\n\n`;

  // 五维诊断
  report += `📊 五维诊断报告\n`;
  report += `━━━━━━━━━━━━━━━━━━━━\n`;
  report += `📐 内容增量：[${fiveDim.content.level}]\n`;
  report += `🎯 用户痛点：[${fiveDim.pain.level}]\n`;
  report += `🗣️ 句法粗糙度：[${fiveDim.roughness}]\n`;
  report += `🌡️ 情绪温度：[${fiveDim.temp}]\n`;
  report += `🔒 安全合规：[${fatal.allPassed ? '安全(✅)' : '危险(❌)'}]\n\n`;

  // AI 特征扫描
  report += `🔎 AI 特征扫描报告\n`;
  report += `━━━━━━━━━━━━━━━━━━━━\n`;
  report += `强信号（必须修复）：\n`;
  for (const [key, val] of Object.entries(ai.strong)) {
    if (val.triggered) {
      const paraInfo = val.paras && val.paras.length > 0 ? `[段落${val.paras.join(',')}]` : '';
      const detail = val.detail ? ` ${val.detail}` : '';
      report += `  ${key} ${paraInfo} ${val.label} → 修复：${val.fix}${detail}\n`;
    } else {
      report += `  ${key} ✅ 未触发\n`;
    }
  }
  report += `  强信号修复数：${ai.strongTriggered}/4\n\n`;

  report += `中信号（高频需修复）：\n`;
  for (const [key, val] of Object.entries(ai.medium)) {
    if (val.triggered) {
      const paraInfo = val.paras && val.paras.length > 0 ? `[段落${val.paras.join(',')}]` : '';
      const detail = val.detail ? ` ${val.detail}` : '';
      report += `  ${key} ${paraInfo} ${val.label} → 修复：${val.fix}${detail}\n`;
    } else {
      report += `  ${key} ✅ 未触发\n`;
    }
  }
  report += `  中信号触发数：${ai.mediumTriggered}/10\n\n`;

  report += `弱信号（体裁相关）：\n`;
  for (const [key, val] of Object.entries(ai.weak)) {
    report += `  ${key} ${val.triggered ? '⚠️ 触发：' + val.fix : '✅ 未触发'}\n`;
  }
  report += `  弱信号触发数：${ai.weakTriggered}/3\n\n`;

  report += `综合 AI 味评级：${ai.aiRating}\n`;

  // ── 终端输出 ──
  console.log('\n' + report);

  // ── 保存报告 ──
  const reportDir = path.join(__dirname, '..', 'analyses');
  if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, 'quality-report.md');
  fs.writeFileSync(reportPath, report, 'utf8');
  console.log(`📝 质检报告已保存：${reportPath}`);
}

main();
