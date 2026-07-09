const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

const coreMarkdownFiles = [
  'SKILL.md',
  'agent-1-topic.md',
  'agent-2-title.md',
  'agent-3-viral.md',
  'agent-4-quality.md',
  'agent-5-hot-news.md',
  'rules-database.md',
  'writing-template.md',
  'quality-checklist.md',
  'grill-me-integration.md',
  'agent-browser-integration.md',
  'jrtt-methodology.md',
  'CHANGELOG.md',
  'DELIVERY_MANIFEST.md',
];

const scriptFiles = [
  'gen_docx_v5.js',
  'gen_docx.js',
  'gen_docx_fast.js',
  'gen_docx_template.js',
  'md_to_json.js',
  'benchmark_docx.js',
  'validate_skill.js',
  'firecrawl_scraper.js',
  'archive_featured.js',
  'auto_evolve_loop.js',
  'run_grill.js',
];

const ok = '[✓]';
const fail = '[✗]';
const green = (text) => `\x1b[32m${text}\x1b[0m`;
const red = (text) => `\x1b[31m${text}\x1b[0m`;
const dim = (text) => `\x1b[2m${text}\x1b[0m`;

let hasError = false;

console.log('');
console.log('🔍 jrtt-skill-pack 项目完整性自检报告');
console.log('══════════════════════════════════════');
console.log('');

console.log('📄 核心 Markdown 文件');
for (const file of coreMarkdownFiles) {
  const exists = fs.existsSync(path.join(rootDir, file));
  const symbol = exists ? ok : fail;
  const line = exists ? green(symbol) : red(symbol);
  console.log(`${line} ${file}`);
  if (!exists) hasError = true;
}

console.log('');
console.log('📜 JS 脚本文件');
for (const file of scriptFiles) {
  const exists = fs.existsSync(path.join(rootDir, 'scripts', file));
  const symbol = exists ? ok : fail;
  const line = exists ? green(symbol) : red(symbol);
  console.log(`${line} scripts/${file}`);
  if (!exists) hasError = true;
}

console.log('');
console.log('⚙️  package.json 配置检查');

const packageJsonPath = path.join(rootDir, 'package.json');
const packageJsonExists = fs.existsSync(packageJsonPath);

if (!packageJsonExists) {
  console.log(`${red(fail)} package.json 不存在`);
  hasError = true;
} else {
  try {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    const nameOk = packageJson.name === 'jrtt-skill-pack';
    const packageLine = nameOk ? ok : fail;
    console.log(`${nameOk ? green(packageLine) : red(packageLine)} package.json name = ${packageJson.name}`);
    if (!nameOk) hasError = true;
  } catch (error) {
    console.log(`${red(fail)} package.json 无法解析：${error.message}`);
    hasError = true;
  }
}

console.log('');
console.log('══════════════════════════════════════════════');

if (hasError) {
  console.log(red('⚠️ [ERROR] 检测到项目文件缺失或配置异常，请检查上方清单！'));
  process.exit(1);
}

console.log(green('🎉 [SUCCESS] jrtt-skill-pack 项目完整性验证通过！'));
process.exit(0);
