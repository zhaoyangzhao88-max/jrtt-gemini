#!/usr/bin/env node

/**
 * scripts / clean_featured_raw.js
 *
 * 精选正文 HTML 降噪清洗与提取器
 *
 * 用法：node scripts/clean_featured_raw.js
 *
 * 工作流：
 *   1. 读取上一阶段 agent_browser_featured.js 存留的原始 HTML：
 *      analyses/temp_featured_raw.html
 *   2. 精细化提取：标题、正文主体、图片标签
 *   3. 降噪过滤：菜单、作者卡片、广告、空白占位符
 *   4. 组装为纯净 Markdown 并写入 analyses/clean_featured_article.md
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ──────────────────────────────────────────────
// 0. 路径常量
// ──────────────────────────────────────────────
const project_ROOT = path.resolve(__dirname, '..');
const INPUT_FILE  = path.join(project_ROOT, 'analyses', 'temp_featured_raw.html');
const OUTPUT_FILE = path.join(project_ROOT, 'analyses', 'clean_featured_article.md');

// ──────────────────────────────────────────────
// 1. 输入读取与校验
// ──────────────────────────────────────────────
if (!fs.existsSync(INPUT_FILE)) {
  console.error('');
  console.error('✗ [clean_featured_raw] 输入文件不存在。');
  console.error(`  期望路径：${INPUT_FILE}`);
  console.error('  请先运行：node scripts/agent_browser_featured.js <url>');
  console.error('');
  process.exit(1);
}

const rawHtml = fs.readFileSync(INPUT_FILE, 'utf8');

if (!rawHtml || rawHtml.trim().length < 100) {
  console.error('');
  console.error('✗ [clean_featured_raw] 输入文件为空或过短（< 100 字符）。');
  console.error('  可能原因：上一阶段抓取失败、页面未正常加载。');
  console.error(`  实际大小：${rawHtml.length} 字符`);
  console.error('');
  process.exit(1);
}

console.log('');
console.log('══════════════════════════════════════════════');
console.log('  [clean_featured_raw] HTML 降噪清洗开始');
console.log(`  输入：${INPUT_FILE}`);
console.log(`  原始大小：${rawHtml.length} 字符`);
console.log('══════════════════════════════════════════════');
console.log('');

// ──────────────────────────────────────────────
// 2. 工具函数
// ──────────────────────────────────────────────

/**
 * 去除所有 HTML 标签，保留内部文本
 */
function stripTags(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')          // <br> → 换行
    .replace(/<\/p\s*>/gi, '\n\n')           // </p> → 双换行
    .replace(/<\/div\s*>/gi, '\n')            // </div> → 换行
    .replace(/<\/h[1-6]\s*>/gi, '\n\n')       // </h1-6> → 双换行
    .replace(/<\/li\s*>/gi, '\n')             // </li> → 换行
    .replace(/<\/blockquote\s*>/gi, '\n\n')    // </blockquote> → 双换行
    .replace(/<[^>]+>/g, '')                  // 去除所有剩余标签
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&hellip;/g, '…')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '—');
}

/**
 * 深度去除 HTML 标签并压缩空白
 */
function cleanText(html) {
  return stripTags(html)
    .replace(/[ \t]+/g, ' ')                  // 水平空白压缩为单空格
    .replace(/\n{3,}/g, '\n\n')               // 最多双换行
    .trim();
}

/**
 * 从 HTML 字符串中提取第一个匹配的 <img> 标签的 src 和 alt
 * @returns {{ src: string, alt: string } | null}
 */
function extractFirstImg(html) {
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*?(?:alt=["']([^"']*)["'])?[^>]*?>/i;
  const m = html.match(imgRegex);
  if (!m) return null;
  return { src: m[1], alt: m[2] || '' };
}

/**
 * 从 HTML 字符串中提取所有 <img> 标签
 * @returns<Array<{ src: string, alt: string, caption: string }>
 */
function extractAllImgs(html) {
  const results = [];
  const imgRegex = /<img[^>]*>/gi;
  let match;
  while ((match = imgRegex.exec(html)) !== null) {
    const tag = match[0];
    const srcMatch = tag.match(/src=["']([^"']+)["']/i);
    const altMatch = tag.match(/alt=["']([^"']*)["']/i);
    if (srcMatch) {
      results.push({
        src: srcMatch[1],
        alt: altMatch ? altMatch[1] : '',
        caption: '',
      });
    }
  }
  return results;
}

/**
 * 从 <figure> / <figcaption> 或相邻 <p> 中提取图片描述
 */
function extractFigcaption(html, imgSrc) {
  // 尝试 figure + figcaption 模式
  const figRegex = /<figure[^>]*>.*?<img[^>]+src=["'][^"']*["'][^>]*>.*?<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i;
  const m = html.match(figRegex);
  if (m) return cleanText(m[1]);

  // 尝试 img 后紧跟的 em / span.caption
  const afterRegex = new RegExp(
    `<img[^>]+src=["']${imgSrc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>\\s*(?:<em[^>]*>([\\s\\S]*?)</em>|<span[^>]*class=["'][^"']*caption[^"']*["'][^>]*>([\\s\\S]*?)</span>)`,
    'i'
  );
  const m2 = html.match(afterRegex);
  if (m2) return cleanText(m2[1] || m2[2]);

  return '';
}

// ──────────────────────────────────────────────
// 3. 标题提取
// ──────────────────────────────────────────────
function extractTitle(html) {
  // 策略 1：<h1 class="article-title"> 或类似
  const h1ClassMatch = html.match(
    /<h1[^>]*class=["'][^"']*(?:article-title|title|headline)[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i
  );
  if (h1ClassMatch) {
    const t = cleanText(h1ClassMatch[1]);
    if (t.length >= 2) return t;
  }

  // 策略 2：任意 <h1>
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match) {
    const t = cleanText(h1Match[1]);
    if (t.length >= 2) return t;
  }

  // 策略 3：<div class="article-content"> 上方的 H1
  const aboveMatch = html.match(
    /<h1[^>]*>([\s\S]*?)<\/h1>\s*<div[^>]*class=["'][^"']*(?:article-content|article-body|post-content)[^"']*["']/i
  );
  if (aboveMatch) {
    const t = cleanText(aboveMatch[1]);
    if (t.length >= 2) return t;
  }

  // 策略 4：<title> 标签
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    let t = cleanText(titleMatch[1]);
    // 清洗常见后缀：" - 今日头条" / " - 头条" / " | ..."
    t = t.replace(/\s*[—\-|]\s*(?:今日头条|头条|Toutiao|百度).*$/i, '').trim();
    if (t.length >= 2) return t;
  }

  // 策略 5：og:title meta 标签
  const ogMatch = html.match(
    /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["'][^>]*>/i
  ) || html.match(
    /<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["'][^>]*>/i
  );
  if (ogMatch) {
    const t = cleanText(ogMatch[1]);
    if (t.length >= 2) return t;
  }

  return null;
}

// ──────────────────────────────────────────────
// 4. 正文主体提取（核心降噪）
// ──────────────────────────────────────────────
function extractBody(html) {
  // ── 策略 A：定位今日头条 / 常见 CMS 的正文容器 ──
  const containerSelectors = [
    // 今日头条
    /<div[^>]*class=["'][^"']*article-content[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?:<div|<\/article)/i,
    /<div[^>]*class=["'][^"']*article-body[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?:<div|<\/article)/i,
    // 通用
    /<article[^>]*>([\s\S]*?)<\/article>/i,
    /<div[^>]*class=["'][^"']*post-content[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?:<div)/i,
    /<div[^>]*class=["'][^"']*content[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?:<div)/i,
    // 文学城
    /<div[^>]*id=["']articleContent["'][^>]*>([\s\S]*?)<\/div>/i,
    /<div[^>]*id=["']content["'][^>]*>([\s\S]*?)<\/div>/i,
  ];

  for (const sel of containerSelectors) {
    const m = html.match(sel);
    if (m && cleanText(m[1]).length > 100) {
      return m[1];
    }
  }

  // ── 策略 B：段落文本密度兜底算法 ──
  //    将 HTML 按 <div> / <section> 分块，计算每块的“文本密度”
  //    （文本字符数 / 总字符数），选择密度最高且文本量最大的块
  console.log('  ▸ 未检测到标准正文容器，启用段落密度兜底算法 …');

  const blockRegex = /<(?:div|section)[^>]*>([\s\S]*?)<\/(?:div|section)>/gi;
  let bestBlock = '';
  let bestScore = 0;
  let match;

  while ((match = blockRegex.exec(html)) !== null) {
    const blockHtml = match[1];
    const blockText = cleanText(blockHtml);
    const textLen = blockText.replace(/\s/g, '').length;
    const totalLen = blockHtml.length;

    // 跳过太短的块
    if (textLen < 80) continue;

    // 跳过包含大量 <a> 标签的块（导航/菜单）
    const anchorCount = (blockHtml.match(/<a\s/gi) || []).length;
    if (anchorCount > 5) continue;

    // 跳过包含“评论”“点赞”“收藏”“分享”等关键词的块
    if (/评论|点赞|收藏|分享|转发|举报|热门|推荐|猜你喜欢/i.test(blockText)) continue;

    // 密度 = 文本字符数 / 总字符数
    const density = totalLen > 0 ? textLen / totalLen : 0;
    // 综合评分：文本长度 × 密度
    const score = textLen * density;

    if (score > bestScore) {
      bestScore = score;
      bestBlock = blockHtml;
    }
  }

  if (bestBlock && cleanText(bestBlock).length > 100) {
    return bestBlock;
  }

  // ── 策略 C：聚合所有 <p> 标签 ──
  console.log('  ▸ 密度算法未命中，启用 <p> 标签聚合兜底 …');
  const paragraphs = [];
  const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  while ((match = pRegex.exec(html)) !== null) {
    const text = cleanText(match[1]);
    // 过滤太短的段落（可能是菜单项、按钮文字）
    if (text.length < 15) continue;
    // 过滤含“登录”“注册”“下载”等关键词的段落
    if (/登录|注册|下载APP|扫码|关注|粉丝/i.test(text)) continue;
    paragraphs.push(text);
  }

  if (paragraphs.length > 0) {
    return paragraphs.join('\n\n');
  }

  // ── 策略 D：最终兜底 ──
  console.log('  ⚠ 所有策略均不理想，使用 body 全文本兜底。');
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    return bodyMatch[1];
  }

  return html;
}

// ──────────────────────────────────────────────
// 5. 正文后处理：过滤噪音段落
// ──────────────────────────────────────────────
function filterNoiseParagraphs(bodyHtml) {
  const lines = bodyHtml.split(/\n/);
  const filtered = [];

  // 噪音模式
  const noisePatterns = [
    /^\s*$/,
    /^[·•\-\*\=\_\~]{3,}\s*$/,
    /^\s*责任编辑[：:]/,
    /^\s*责编[：:]/,
    /^\s*来源[：:]/,
    /^\s*编辑[：:]/,
    /^\s*记者[：:]/,
    /^\s*版权声明/,
    /^\s*免责声明/,
    /^\s*举报/,
    /^\s*评论\s*\d*/,
    /^\s*喜欢\s*\d*/,
    /^\s*不喜欢\s*\d*/,
    /^\s*转发/,
    /^\s*收藏/,
    /^\s*分享/,
    /^\s*赞\s*\d*/,
    /^\s*踩\s*\d*/,
    /^\s*下一篇/,
    /^\s*上一篇/,
    /^\s*猜你喜欢/,
    /^\s*热门推荐/,
    /^\s*相关推荐/,
    /^\s*热门评论/,
    /^\s*最新评论/,
    /^\s*全部评论/,
    /^\s*查看更多/,
    /^\s*展开全文/,
    /^\s*收起/,
    /^\s*阅读\s*\d+/,
    /^\s*\d+\s*人\s*阅读/,
    /^\s*\d+\s*人\s*点赞/,
    /^\s*发布于/,
    /^\s*发布时间/,
    /^\s*发布：/,
    /^\s*作者\s*[:：]/,
    /^\s*返回首页/,
    /^\s*回到首页/,
    /^\s*首页\s*>/,
    /^\s*正文\s*\d*\s*字/,
    /^\s*时间\s*[:：]/,
    /^\s*点赞\s*\d*/,
    /^\s*收藏\s*\d*/,
    /^\s*转发\s*\d*/,
    /^\s*评论\s*\d+/,
    /^\s*阅读\s*\d+/,
    /^\s*喜欢\s*\d+/,
    /^\s*不喜欢\s*\d+/,
    /^\s*踩\s*\d+/,
    /^\s*赞\s*\d+/,
    /^\s*\d+\s*人\s*点赞/,
    /^\s*\d+\s*人\s*阅读/,
    /^\s*\d+\s*人\s*收藏/,
    /^\s*\d+\s*人\s*转发/,
    /^\s*👍\s*点赞/,
    /^\s*⭐\s*收藏/,
    /^\s*↗\s*分享/,
    /^\s*💬\s*评论/,
    /^\s*责任编辑/,
    /^\s*责编/,
    /^\s*来源\s*[:：]/,
    /^\s*编辑\s*[:：]/,
    /^\s*记者\s*[:：]/,
  ];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      filtered.push('');
      continue;
    }

    let isNoise = false;
    for (const pat of noisePatterns) {
      if (pat.test(trimmed)) {
        isNoise = true;
        break;
      }
    }

    if (!isNoise) {
      filtered.push(trimmed);
    }
  }

  // 合并多余空行
  return filtered.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ──────────────────────────────────────────────
// 6. 将正文 HTML 转为 Markdown 段落
// ──────────────────────────────────────────────
function bodyHtmlToMarkdown(bodyHtml) {
  let text = bodyHtml;

  // 处理 <h2> ~ <h6> 标题
  text = text.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n\n## $1\n\n');
  text = text.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n\n### $1\n\n');
  text = text.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '\n\n#### $1\n\n');
  text = text.replace(/<h5[^>]*>([\s\S]*?)<\/h5>/gi, '\n\n##### $1\n\n');
  text = text.replace(/<h6[^>]*>([\s\S]*?)<\/h6>/gi, '\n\n###### $1\n\n');

  // 处理 <blockquote>
  text = text.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (m, inner) => {
    const cleaned = cleanText(inner);
    return '\n\n> ' + cleaned.replace(/\n/g, '\n> ') + '\n\n';
  });

  // 处理 <strong> / <b>
  text = text.replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**');

  // 处理 <em> / <i>
  text = text.replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*');

  // 处理 <figure> + <figcaption> → [img] 格式
  text = text.replace(
    /<figure[^>]*>([\s\S]*?)<\/figure>/gi,
    (m, inner) => {
      const imgMatch = inner.match(/<img[^>]*>/i);
      if (!imgMatch) return '';
      const srcMatch = imgMatch[0].match(/src=["']([^"']+)["']/i);
      const altMatch = imgMatch[0].match(/alt=["']([^"']*)["']/i);
      const figMatch = inner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);

      const src = srcMatch ? srcMatch[1] : '';
      const alt = figMatch ? cleanText(figMatch[1]) : (altMatch ? altMatch[1] : '');

      if (!src) return '';
      return `\n\n[img] ${alt} → ${src}\n\n`;
    }
  );

  // 处理独立 <img> 标签 → [img] 格式
  text = text.replace(/<img[^>]*>/gi, (tag) => {
    const srcMatch = tag.match(/src=["']([^"']+)["']/i);
    const altMatch = tag.match(/alt=["']([^"']*)["']/i);
    const src = srcMatch ? srcMatch[1] : '';
    const alt = altMatch ? altMatch[1] : '';
    if (!src) return '';
    return `[img] ${alt} → ${src}`;
  });

  // 处理 <a> 链接
  text = text.replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');

  // 处理 <li>
  text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n');
  text = text.replace(/<\/?[ou]l[^>]*>/gi, '\n');

  // 处理 <hr>
  text = text.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');

  // 处理 <br>
  text = text.replace(/<br\s*\/?>/gi, '\n');

  // 去除所有剩余标签
  text = text.replace(/<[^>]+>/g, '');

  // HTML 实体解码
  text = text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&hellip;/g, '…')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '—');

  return text;
}

// ──────────────────────────────────────────────
// 7. 主流程
// ──────────────────────────────────────────────
function main() {
  // ── 7.1 提取标题 ──
  console.log('  [1/4] 提取文章标题 …');
  const title = extractTitle(rawHtml);
  if (title) {
    console.log(`    ✓ 标题：${title}`);
  } else {
    console.log('    ⚠ 未提取到标题，将使用默认占位。');
  }

  // ── 7.2 提取正文主体 ──
  console.log('  [2/4] 提取正文主体 …');
  let bodyHtml = extractBody(rawHtml);

  // 去除正文中与标题重复的 h1 标签
  if (title) {
    bodyHtml = bodyHtml.replace(
      /<h1[^>]*>[\s\S]*?<\/h1>/i,
      ''
    );
  }

  // 去除文章元信息栏（作者、发布时间、评论数等）
  bodyHtml = bodyHtml.replace(
    /<div[^>]*class=["'][^"']*(?:article-info|article-meta|post-meta|info-bar)[^"']*["'][^>]*>[\s\S]*?<\/div>/i,
    ''
  );

  console.log(`    ✓ 正文 HTML 片段：${bodyHtml.length} 字符`);

  // ── 7.3 提取正文中的图片 ──
  console.log('  [3/4] 提取图片标签 …');
  const imgs = extractAllImgs(bodyHtml);
  console.log(`    ✓ 发现 ${imgs.length} 个图片标签`);

  // 为每个图片补充 figcaption
  for (const img of imgs) {
    if (!img.alt) {
      img.caption = extractFigcaption(bodyHtml, img.src);
    } else {
      img.caption = img.alt;
    }
  }

  // ── 7.4 转换为 Markdown ──
  console.log('  [4/4] 组装 Markdown …');

  // 将 <img> 标签替换为 [img] 占位符（避免 bodyHtmlToMarkdown 重复处理）
  let bodyForMd = bodyHtml;
  const imgPlaceholders = [];
  bodyForMd = bodyForMd.replace(/<img[^>]*>/gi, (tag, offset) => {
    const srcMatch = tag.match(/src=["']([^"']+)["']/i);
    const altMatch = tag.match(/alt=["']([^"']*)["']/i);
    const src = srcMatch ? srcMatch[1] : '';
    const alt = altMatch ? altMatch[1] : '';
    const idx = imgPlaceholders.length;
    imgPlaceholders.push({ src, alt });
    return `%%IMG_${idx}%%`;
  });

  // 将正文 HTML 转为 Markdown
  let markdown = bodyHtmlToMarkdown(bodyForMd);

  // 替换占位符为 [img] 格式
  for (let i = 0; i < imgPlaceholders.length; i++) {
    const { src, alt } = imgPlaceholders[i];
    const placeholder = `%%IMG_${i}%%`;
    const imgTag = `[img] ${alt} → ${src}`;
    markdown = markdown.replace(placeholder, imgTag);
  }

  // 过滤噪音段落
  markdown = filterNoiseParagraphs(markdown);

  // ── 7.5 组装最终 Markdown ──
  let output = '';

  // 标题
  if (title) {
    output += `# ${title}\n\n`;
  } else {
    output += `# （未提取到标题）\n\n`;
  }

  // 来源信息
  output += `> 来源：今日头条精选范文\n`;
  output += `> 清洗时间：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}\n\n`;

  // 分隔线
  output += `---\n\n`;

  // 正文
  output += markdown;

  // 尾部清洗
  output = output
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // 确保尾部有换行
  output += '\n';

  // ── 7.6 写入文件 ──
  const outputDir = path.dirname(OUTPUT_FILE);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  fs.writeFileSync(OUTPUT_FILE, output, 'utf8');

  console.log('');
  console.log('══════════════════════════════════════════════');
  console.log('  [clean_featured_raw] 清洗完成 ✓');
  console.log(`  标题：${title || '（未提取）'}`);
  console.log(`  图片：${imgs.length} 个`);
  console.log(`  输出：${OUTPUT_FILE}`);
  console.log(`  大小：${output.length} 字符`);
  console.log('══════════════════════════════════════════════');
  console.log('');
}

// ──────────────────────────────────────────────
// 8. 全局异常兜底
// ──────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('');
  console.error('✗ [clean_featured_raw] 未捕获异常：', err.message);
  console.error(err.stack);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('');
  console.error('✗ [clean_featured_raw] 未处理的 Promise 拒绝：', reason);
  process.exit(1);
});

// ──────────────────────────────────────────────
// 9. 启动
// ──────────────────────────────────────────────
main();
