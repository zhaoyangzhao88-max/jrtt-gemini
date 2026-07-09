#!/usr/bin/env node

/**
 * gen_title_variants.js — 标题变体生成器
 *
 * 用法：node gen_title_variants.js <input_json_file>
 *
 * 基于 writing-template.md 的 13 个标题公式，为文章生成 3-5 个备选标题。
 * 严格遵守头条标题铁律：23-28字、三段式、含搜索关键词、无标题党禁用词。
 */

const fs = require('fs');
const path = require('path');

// ─── CLI ──────────────────────────────────────────────────────────────────────

const [,, inputFile] = process.argv;

if (!inputFile) {
  console.error('❌ 用法：node gen_title_variants.js <input_json_file>');
  process.exit(1);
}

const inputPath = path.resolve(inputFile);
if (!fs.existsSync(inputPath)) {
  console.error(`❌ 文件不存在：${inputPath}`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
const { title, blocks } = data;

// ─── 提取文章关键信息 ─────────────────────────────────────────────────────────

function getFullText() {
  return blocks
    .filter((b) => ['paragraph', 'quote', 'heading', 'interaction'].includes(b.type))
    .map((b) => b.text)
    .join('\n');
}

const fullText = getFullText();
const paragraphs = blocks.filter((b) => b.type === 'paragraph').map((b) => b.text);
const headings = blocks.filter((b) => b.type === 'heading').map((b) => b.text);
const firstPara = paragraphs[0] || '';

// ─── 关键词提取 ────────────────────────────────────────────────────────────────

const STOP_WORDS = new Set([
  '什么', '怎么', '为什么', '是不是', '能不能', '可以', '就是', '不是',
  '这个', '那个', '这些', '那些', '这样', '那样', '这里', '那里',
  '一个', '没有', '但是', '然后', '之后', '之前', '因为', '所以',
  '如果', '虽然', '不过', '而且', '或者', '还是', '已经', '可能',
  '应该', '需要', '能够', '一直', '一样', '一定', '这么', '那么',
  '多么', '非常', '比较', '其实', '确实', '当然', '他们', '她们',
  '它们', '我们', '你们', '自己', '别人', '大家', '其中', '之间',
  '以上', '以下', '以前', '以后', '当时', '开始', '结束', '发现',
  '觉得', '认为', '知道', '看到', '听到', '回来', '回去', '过来',
  '过去', '出来', '进去', '上来', '下去', '每个', '所有', '任何',
  '其他', '另外', '越来越', '有人', '其实', '不过', '然后', '之后',
  '回来', '回去', '过来', '过去', '出来', '进去',
]);

/**
 * 提取有意义的中文关键词。
 * 策略：按标点分句 → 滑动窗口提取 2-4 字词组 → 停用词过滤 → 词频排序
 * 优先选择在多个句子中出现的词（跨句高频 = 主题词）
 */
function extractKeywords(text) {
  const segments = text.split(/[，。！？、；：""''（）\[\]\n\r\s]+/).filter((s) => s.length >= 2);
  const freq = {};
  const docFreq = {}; // 跨句频率

  for (const seg of segments) {
    const seenInSeg = new Set();
    for (let len = 4; len >= 2; len--) {
      for (let i = 0; i <= seg.length - len; i++) {
        const w = seg.slice(i, i + len);
        if (/^[一-鿿]+$/.test(w) && !STOP_WORDS.has(w)) {
          freq[w] = (freq[w] || 0) + 1;
          if (!seenInSeg.has(w)) {
            docFreq[w] = (docFreq[w] || 0) + 1;
            seenInSeg.add(w);
          }
        }
      }
    }
  }

  // 综合排序：词频 + 跨句频率加权
  return Object.entries(freq)
    .map(([w, f]) => ({ w, f, df: docFreq[w] || 1, score: f * 0.6 + docFreq[w] * 0.4 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map((e) => e.w);
}

const keywords = extractKeywords(fullText);
let topKeywords = keywords.slice(0, 5);

// 从标题中提取额外关键词
const titleKeywords = extractKeywords(title).filter((w) => !topKeywords.includes(w));
topKeywords = [...topKeywords, ...titleKeywords.slice(0, 3)];

// 提取数字
const numbers = fullText.match(/\d+[.,]?\d*/g) || [];
const topNumbers = [...new Set(numbers)].slice(0, 3);

// ─── 13 个标题公式 ────────────────────────────────────────────────────────────

const TITLE_FORMULAS = [
  {
    id: 'F1', name: '数字冲击',
    template: (ctx) => {
      const num = ctx.numbers[0] || '3';
      const kw1 = ctx.keywords[0] || '细节';
      const kw2 = ctx.keywords[1] || '背后';
      return `${num}个${kw1}，看出${kw2}的真相`;
    },
  },
  {
    id: 'F2', name: '反差对比',
    template: (ctx) => {
      const kw1 = ctx.keywords[0] || '他';
      const kw2 = ctx.keywords[1] || '别人';
      return `${kw1}看起来普通，${kw2}却没想到`;
    },
  },
  {
    id: 'F3', name: '热点+角度',
    template: (ctx) => {
      const kw = ctx.keywords[0] || '这件事';
      return `${kw}背后，普通人最该知道的事`;
    },
  },
  {
    id: 'F4', name: '痛点+共鸣',
    template: (ctx) => {
      return `你担心的不是${ctx.keywords[0] || '眼前'}，而是没人告诉你`;
    },
  },
  {
    id: 'F5', name: '名人+反差',
    template: (ctx) => {
      const person = ctx.keywords[0] || '他';
      return `${person}最难的，不是${ctx.keywords[1] || '成功'}，而是这一步`;
    },
  },
  {
    id: 'F6', name: '疑问式',
    template: (ctx) => {
      const kw = ctx.keywords[0] || '这件事';
      return `为什么${kw}越来越${ctx.keywords[1] || '多'}？答案出乎意料`;
    },
  },
  {
    id: 'F7', name: '数据比较',
    template: (ctx) => {
      const n1 = ctx.numbers[0] || '3000';
      const n2 = ctx.numbers[1] || '8000';
      return `${n1}元 vs ${n2}元，差距不只是${ctx.keywords[0] || '价格'}`;
    },
  },
  {
    id: 'F8', name: '恐惧避坑',
    template: (ctx) => {
      const num = ctx.numbers[0] || '3';
      return `不知道这${num}件事，你可能会后悔`;
    },
  },
  {
    id: 'F9', name: '内幕揭秘',
    template: (ctx) => {
      return `${ctx.keywords[0] || '圈内人'}不会告诉你的真相`;
    },
  },
  {
    id: 'F10', name: '站队争议',
    template: (ctx) => {
      const kw = ctx.keywords[0] || '这样做';
      return `${kw}真的是对的吗？答案没那么简单`;
    },
  },
  {
    id: 'F11', name: '逆袭故事',
    template: (ctx) => {
      const n1 = ctx.numbers[0] || '0';
      const n2 = ctx.numbers[1] || '100';
      return `从${n1}到${n2}万，他只做对了${ctx.keywords[0] || '一件事'}`;
    },
  },
  {
    id: 'F12', name: '结果承诺',
    template: (ctx) => {
      const num = ctx.numbers[0] || '30';
      return `${num}天${ctx.keywords[0] || '改变'}，先看清问题在哪`;
    },
  },
  {
    id: 'F13', name: '国家类比',
    template: (ctx) => {
      const kw = ctx.keywords[0] || '这件事';
      return `${kw}正在发生，我们能学到什么`;
    },
  },
];

// ─── 标题生成 ─────────────────────────────────────────────────────────────────

function countChars(text) {
  return text.replace(/\s/g, '').length;
}

const BANNED_WORDS = ['震惊', '炸锅', '删前速存', '不转不是中国人'];
const SEARCH_KEYWORDS = ['为什么', '怎么', '是什么', '是真的吗', '怎么办', '如何', '哪些', '有什么', '是不是', '为啥'];

function validateTitle(t) {
  const issues = [];
  const len = countChars(t);
  if (len < 23) issues.push(`字数偏少（${len}字，建议23-28字）`);
  if (len > 28) issues.push(`字数偏多（${len}字，建议23-28字）`);
  const banned = BANNED_WORDS.filter((w) => t.includes(w));
  if (banned.length > 0) issues.push(`含禁用词：${banned.join('、')}`);
  const hasSearch = SEARCH_KEYWORDS.some((w) => t.includes(w));
  if (!hasSearch) issues.push('缺少搜索关键词');
  return issues;
}

// 构建上下文
const ctx = {
  keywords: topKeywords,
  numbers: topNumbers,
  headings,
  firstPara,
  originalTitle: title,
};

// 生成所有公式变体
const allVariants = TITLE_FORMULAS.map((f) => {
  try {
    const t = f.template(ctx);
    return { formula: f.id, name: f.name, title: t, issues: validateTitle(t), length: countChars(t) };
  } catch {
    return null;
  }
}).filter(Boolean);

// 按问题数排序，选最优 3 个
const sorted = allVariants.sort((a, b) => a.issues.length - b.issues.length || Math.abs(25 - a.length) - Math.abs(25 - b.length));
const top3 = sorted.slice(0, 3);

// ─── 输出 ─────────────────────────────────────────────────────────────────────

console.log('');
console.log('📦 备用标题池');
console.log('━━━━━━━━━━━━━━━━━━━━');
console.log(`🏆 原标题（首发使用）：${title}`);
console.log(`   字数：${countChars(title)}字`);
const origIssues = validateTitle(title);
if (origIssues.length > 0) {
  console.log(`   ⚠️  ${origIssues.join('；')}`);
}
console.log('');

top3.forEach((v, i) => {
  const icon = i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉';
  console.log(`${icon} 备选 ${i + 1} [${v.formula}·${v.name}]`);
  console.log(`   ${v.title}`);
  console.log(`   字数：${v.length}字${v.issues.length > 0 ? '  ⚠️ ' + v.issues.join('；') : '  ✅ 合规'}`);
  console.log('');
});

console.log('━━━━━━━━━━━━━━━━━━━━');
console.log('⚠️ 切换规则：24h 内最多切换 2 次，超过可能触发"频繁修改"降权');
console.log('');

// ─── 保存到 JSON ──────────────────────────────────────────────────────────────

const output = {
  original: title,
  variants: top3.map((v) => ({
    formula: v.formula,
    name: v.name,
    title: v.title,
    length: v.length,
    issues: v.issues,
  })),
  generatedAt: new Date().toISOString(),
};

const outputPath = path.join(__dirname, '..', 'title_variants.json');
fs.writeFileSync(outputPath, JSON.stringify(output, null, 2) + '\n', 'utf8');
console.log(`📝 标题变体已保存：${outputPath}`);
