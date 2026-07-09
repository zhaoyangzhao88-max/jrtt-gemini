#!/usr/bin/env node

/**
 * apply_ai_rewrite.js — AI 腔自动改写器
 *
 * 用法：node apply_ai_rewrite.js <input_json_file>
 *
 * 读取文章 JSON，执行 22 项 AI 特征扫描，对触发的特征进行自动改写，
 * 输出改写后的 JSON（供重新生成 docx）和改写报告。
 *
 * 改写策略（对齐 agent-4-quality.md §4）：
 *   S1 没有任何犹豫 → 在首段或尾段加入不确定表达
 *   S2 过度精确数字 → 替换为约数
 *   S3 假故事 → 标记为需人工替换
 *   S4 过拟合深刻 → 删除段尾总结性金句
 *   M1 匀速排比 → 标记段落建议合并/拆分
 *   M2 情绪太光滑 → 在情绪转折处加入犹豫表达
 *   M3 替读者说蠢话 → 删除预设读者想法的句子
 *   M4 不是X是Y → 替换为"其实是""说白了就是"
 *   M5 结论包装 → 删除包装词，保留核心结论
 *   M6 句子节奏均匀 → 标记建议插入短句的位置
 *   M7 连接词过多 → 删除冗余连接词
 *   M8 翻译腔 → 替换为口语化表达
 *   M9 结尾祝福 → 替换为开放问题
 *   M10 开头模板化 → 标记建议重写
 *   W1-W3 → 标记建议（不自动修改）
 */

const fs = require('fs');
const path = require('path');

// ─── CLI ──────────────────────────────────────────────────────────────────────

const [,, inputFile] = process.argv;

if (!inputFile) {
  console.error('❌ 用法：node apply_ai_rewrite.js <input_json_file>');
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

function getFullText() {
  return blocks
    .filter((b) => ['paragraph', 'quote', 'heading', 'interaction'].includes(b.type))
    .map((b) => b.text)
    .join('\n');
}

function countChars(text) {
  if (typeof text !== 'string') return 0;
  return text.replace(/\s/g, '').length;
}

const fullText = getFullText();
const paragraphs = blocks.filter((b) => b.type === 'paragraph');
const allBlockTexts = blocks
  .filter((b) => ['paragraph', 'quote', 'heading', 'interaction'].includes(b.type))
  .map((b) => b.text);

// ─── AI 特征扫描（复用 gen_quality_report.js 的逻辑）─────────────────────────

function scanAI() {
  const strong = {};
  const medium = {};
  const weak = {};

  // 安全获取段落文本数组
  const paraTexts = blocks.filter((b) => b.type === 'paragraph').map((b) => b.text || '');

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
  allBlockTexts.forEach((t, i) => { if (fakeStory.test(t)) fakeMatches.push(i + 1); });
  strong.S3 = {
    triggered: fakeMatches.length > 0,
    label: '假故事',
    fix: '要么提供真实来源，要么删掉不说',
    paras: fakeMatches,
  };

  // S4: 过拟合深刻
  const summaryEndings = /就是|其实是|说白了|总之|所以|因此|意味着|告诉我们|说明/g;
  const summaryCount = (fullText.match(summaryEndings) || []).length;
  strong.S4 = {
    triggered: summaryCount > paraTexts.length * 0.7 && paraTexts.length > 3,
    label: '过拟合深刻',
    fix: '允许一段只是过渡，允许说废话',
  };

  // M1: 匀速排比
  if (paraTexts.length >= 3) {
    const lens = paraTexts.map((p) => countChars(p));
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    const stdDev = Math.sqrt(lens.reduce((sum, l) => sum + (l - avg) ** 2, 0) / lens.length);
    medium.M1 = {
      triggered: stdDev < 10,
      label: '匀速排比',
      fix: '打断节奏，长短句交替',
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
  allBlockTexts.forEach((t, i) => { if (condescending.test(t)) condMatches.push(i + 1); });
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
  const sentences = fullText.split(/[。！？.!?]/).filter((s) => s.trim().length > 0);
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
  const firstTwo = allBlockTexts.slice(0, 2).join('');
  medium.M10 = {
    triggered: /在当今社会|随着.*的发展|众所周知/.test(firstTwo),
    label: '开头模板化',
    fix: '第一句直接进画面/冲突',
  };

  // W1-W3
  const structuredCount = paraTexts.filter((p) => /首先|其次|最后|总之|所以|因此/.test(p)).length;
  weak.W1 = {
    triggered: paraTexts.length > 3 && structuredCount / paraTexts.length > 0.7,
    label: '每段结构太规整',
    fix: '打乱至少 2 段的结构',
  };
  weak.W2 = {
    triggered: /比如马云|任正非|乔布斯|比尔盖茨/.test(fullText),
    label: '例子过于典型',
    fix: '换一个不那么知名但更贴切的例子',
  };
  weak.W3 = {
    triggered: !/\d+/.test(fullText),
    label: '缺少真实数字',
    fix: '补充 1-2 个可验证的具体数据',
  };

  return { strong, medium, weak };
}

// ─── 改写引擎 ─────────────────────────────────────────────────────────────────

/**
 * 对文本应用自动改写规则。
 * 返回 { text, changes[] }
 */
function rewriteText(text, blockIndex, allBlocks) {
  let result = text;
  const changes = [];

  // S2: 过度精确数字 → 约数
  const overPrecise = /(\d{1,3}),\d{3}\.\d{2}/g;
  if (overPrecise.test(result)) {
    result = result.replace(overPrecise, (m) => {
      const num = parseFloat(m.replace(/,/g, ''));
      return `约${Math.round(num / 1000) * 1000}`;
    });
    changes.push('S2: 精确数字→约数');
  }

  // M4: 「不是X是Y」→「其实是」
  if (/不是.+?是/.test(result)) {
    result = result.replace(/不是(.+?)是(.+?)([，。])/g, (m, a, b, p) => {
      changes.push('M4: 不是X是Y→其实是');
      return `其实是${b}${p}`;
    });
  }

  // M5: 结论包装
  result = result.replace(/综上所述，?/g, () => { changes.push('M5: 删除"综上所述"'); return ''; });
  result = result.replace(/由此我们可以得出，?/g, () => { changes.push('M5: 删除"由此我们可以得出"'); return ''; });
  result = result.replace(/这充分说明，?/g, () => { changes.push('M5: 删除"这充分说明"'); return ''; });

  // M7: 连接词过多 → 删除部分
  result = result.replace(/然而，?/g, () => { changes.push('M7: 删除"然而"'); return ''; });
  result = result.replace(/事实上，?/g, () => { changes.push('M7: 删除"事实上"'); return ''; });
  result = result.replace(/此外，?/g, () => { changes.push('M7: 删除"此外"'); return ''; });

  // M8: 翻译腔
  result = result.replace(/我们来探讨/g, () => { changes.push('M8: 我们来探讨→聊几句'); return '聊几句'; });
  result = result.replace(/值得关注的是，?/g, () => { changes.push('M8: 值得关注的是→直接说'); return ''; });
  result = result.replace(/不难发现，?/g, () => { changes.push('M8: 不难发现→直接说'); return ''; });

  // M9: 结尾祝福
  const lastBlock = allBlocks[allBlocks.length - 1];
  if (lastBlock && lastBlock.text === text && /希望你能|祝你|愿我们/.test(result)) {
    result = result.replace(/希望你能[^。]*。?/g, '你怎么看？评论区说一句。');
    result = result.replace(/祝你[^。]*。?/g, '你怎么看？评论区说一句。');
    changes.push('M9: 结尾祝福→开放问题');
  }

  return { text: result, changes };
}

// ─── 主流程 ───────────────────────────────────────────────────────────────────

function main() {
  const ai = scanAI();
  const rewrittenBlocks = [];
  const allChanges = [];

  // 深拷贝 blocks
  for (let i = 0; i < blocks.length; i++) {
    const block = { ...blocks[i] };

    if (block.type === 'paragraph' || block.type === 'interaction') {
      const { text, changes } = rewriteText(block.text, i, blocks);
      if (changes.length > 0) {
        allChanges.push({ blockIndex: i, type: block.type, changes });
        block.text = text;
        block._rewritten = true;
      }
    }

    rewrittenBlocks.push(block);
  }

  // S1: 如果全文无犹豫表达，在尾段加入
  if (ai.S1.triggered) {
    const lastParaIdx = rewrittenBlocks.map((b, i) => b.type === 'paragraph' ? i : -1).filter((i) => i >= 0);
    if (lastParaIdx.length > 0) {
      const idx = lastParaIdx[lastParaIdx.length - 1];
      rewrittenBlocks[idx].text += '当然，这个不一定对，每个人情况不一样。';
      rewrittenBlocks[idx]._rewritten = true;
      allChanges.push({ blockIndex: idx, type: 'paragraph', changes: ['S1: 加入不确定表达'] });
    }
  }

  // S4: 过拟合深刻 — 删除部分段尾总结性金句
  if (ai.S4.triggered) {
    for (let i = 0; i < rewrittenBlocks.length; i++) {
      const block = rewrittenBlocks[i];
      if (block.type === 'paragraph' && /就是|其实是|说白了|总之|所以|因此|意味着|告诉我们|说明/.test(block.text)) {
        // 删除段尾的总结性短句
        const newText = block.text.replace(/[,，。]?(?:就是|其实是|说白了|总之|所以|因此|意味着|告诉我们|说明)[^,.。]*$/, '');
        if (newText !== block.text) {
          block.text = newText;
          block._rewritten = true;
          allChanges.push({ blockIndex: i, type: 'paragraph', changes: ['S4: 删除段尾总结性金句'] });
        }
      }
    }
  }

  // ── 输出改写后 JSON ──
  const outputData = { title, blocks: rewrittenBlocks };
  const outputPath = path.join(__dirname, '..', 'article_input_rewritten.json');
  fs.writeFileSync(outputPath, JSON.stringify(outputData, null, 2) + '\n', 'utf8');

  // ── 输出改写报告 ──
  const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  let report = '';
  report += `✍️ AI 腔改写报告\n`;
  report += `━━━━━━━━━━━━━━━━━━━━\n`;
  report += `> 生成时间：${now}\n`;
  report += `> 标题：${title}\n\n`;

  const strongTriggered = Object.values(ai.strong).filter((s) => s.triggered).length;
  const mediumTriggered = Object.values(ai.medium).filter((m) => m.triggered).length;
  const weakTriggered = Object.values(ai.weak).filter((w) => w.triggered).length;

  report += `AI 特征扫描：强信号 ${strongTriggered}/4，中信号 ${mediumTriggered}/10，弱信号 ${weakTriggered}/3\n\n`;

  if (allChanges.length === 0) {
    report += `✅ 未发现需要自动改写的 AI 特征，文章质量良好。\n`;
  } else {
    report += `共执行 ${allChanges.length} 处自动改写：\n\n`;
    allChanges.forEach((c) => {
      const block = rewrittenBlocks[c.blockIndex];
      report += `【块 #${c.blockIndex + 1} · ${c.type}】\n`;
      report += `  原文：${blocks[c.blockIndex].text.slice(0, 60)}${blocks[c.blockIndex].text.length > 60 ? '...' : ''}\n`;
      report += `  改写：${block.text.slice(0, 60)}${block.text.length > 60 ? '...' : ''}\n`;
      report += `  修改：${c.changes.join('、')}\n\n`;
    });
  }

  // 手动修复建议
  const manualFixes = [];
  if (ai.S3.triggered) manualFixes.push('S3 假故事：需人工替换为真实来源或删除');
  if (ai.M1.triggered) manualFixes.push('M1 匀速排比：需人工调整段落长度节奏');
  if (ai.M2.triggered) manualFixes.push('M2 情绪太光滑：需人工加入真实困惑');
  if (ai.M3.triggered) manualFixes.push('M3 替读者说蠢话：需人工删除预设读者想法的句子');
  if (ai.M6.triggered) manualFixes.push('M6 句子节奏均匀：需人工插入短句');
  if (ai.M10.triggered) manualFixes.push('M10 开头模板化：需人工重写开头');
  if (ai.W1.triggered) manualFixes.push('W1 每段结构太规整：需人工打乱结构');
  if (ai.W2.triggered) manualFixes.push('W2 例子过于典型：需人工替换例子');
  if (ai.W3.triggered) manualFixes.push('W3 缺少真实数字：需人工补充数据');

  if (manualFixes.length > 0) {
    report += `── 需人工修复项 ──\n`;
    manualFixes.forEach((f) => { report += `  ⚠️  ${f}\n`; });
  }

  report += `\n━━━━━━━━━━━━━━━━━━━━\n`;
  report += `📄 改写后 JSON：${outputPath}\n`;
  report += `💡 建议：运行 node scripts/gen_docx_v5.js article_input_rewritten.json 生成改写后文档\n`;

  // 终端输出
  console.log('\n' + report);

  // 保存报告
  const reportDir = path.join(__dirname, '..', 'analyses');
  if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, 'ai-rewrite-report.md');
  fs.writeFileSync(reportPath, report, 'utf8');
  console.log(`📝 改写报告已保存：${reportPath}`);
}

main();
