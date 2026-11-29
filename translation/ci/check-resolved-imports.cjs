/**
 * 检查 src / prototype 中静态 import/require 是否指向真实文件。
 * 用于在构建前发现引用了缺失模块的情况。
 */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const ALIASES = {
  "@": path.join(ROOT, "src"),
  "@prototype": path.join(ROOT, "prototype"),
};
const SCAN_DIRS = [path.join(ROOT, "src"), path.join(ROOT, "prototype")];
const EXT_TRY = ["", ".js", ".vue", ".json", "/index.js", "/index.vue"];

/** 已知历史缺失引用；新增缺失项仍会使检查失败。 */
const KNOWN_MISSING = new Set([
  "src/components/timeLine/index.vue -> ../../views/entry/common.js",
  "src/views/entry/entryDetails.vue -> ./common.js",
  "src/views/entry/secondClassify.vue -> @/views/entry/common.js",
  "src/views/task/index.vue -> @/views/entry/common.js",
]);

const IMPORT_RE =
  /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;

/**
 * 判断文件是否属于检查明确排除的历史副本。
 * @param {string} rel 相对于前端目录的文件路径。
 * @returns {boolean} 是否跳过该文件。
 */
function shouldSkipFile(rel) {
  if (rel.includes("clearCopy/")) return true;
  if (/\scopy\.vue$/i.test(rel)) return true;
  if (/_重构/.test(rel)) return true;
  if (/待删除/.test(rel)) return true;
  return false;
}

/**
 * 递归收集目录内的 Vue 和 JavaScript 源文件。
 * @param {string} dir 当前遍历目录。
 * @param {string[]} [out=[]] 已收集的绝对路径。
 * @returns {string[]} 收集到的源文件绝对路径。
 */
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else if (/\.(vue|js|mjs|cjs)$/.test(name)) out.push(full);
  }
  return out;
}

/**
 * 解析相对路径或项目别名导入，并保留外部 npm 包不作检查。
 * @param {string} fromFile 导入语句所在文件的绝对路径。
 * @param {string} spec 导入说明符。
 * @returns {string|false|null} 已解析路径、缺失标记或外部包标记。
 */
function resolveImport(fromFile, spec) {
  if (!spec || spec.startsWith("http") || spec.startsWith("//")) return null;
  const isAlias = spec.startsWith("@/") || spec.startsWith("@prototype/");
  const isRelative = spec.startsWith(".");
  if (!isAlias && !isRelative) return null;

  let base;
  if (spec.startsWith("@/")) {
    base = path.join(ALIASES["@"], spec.slice(2));
  } else if (spec.startsWith("@prototype/")) {
    base = path.join(ALIASES["@prototype"], spec.slice("@prototype/".length));
  } else {
    base = path.resolve(path.dirname(fromFile), spec);
  }

  if (fs.existsSync(base) && fs.statSync(base).isDirectory()) return base;

  for (const extension of EXT_TRY) {
    const candidate = base + extension;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return false;
}

/**
 * 从源代码文本中收集静态 import、export 和 require 说明符。
 * @param {string} source 文件源码。
 * @returns {string[]} 导入说明符列表。
 */
function extractSpecs(source) {
  const specs = [];
  let match;
  IMPORT_RE.lastIndex = 0;
  while ((match = IMPORT_RE.exec(source))) specs.push(match[1]);
  return specs;
}

const files = SCAN_DIRS.flatMap((dir) => walk(dir));
const missing = [];

for (const file of files) {
  const relativePath = path.relative(ROOT, file).replace(/\\/g, "/");
  if (shouldSkipFile(relativePath)) continue;
  const source = fs.readFileSync(file, "utf8");
  for (const spec of extractSpecs(source)) {
    if (resolveImport(file, spec) === false) {
      const key = `${relativePath} -> ${spec}`;
      if (KNOWN_MISSING.has(key)) continue;
      missing.push({ file: relativePath, spec });
    }
  }
}

if (missing.length) {
  console.error(`check-resolved-imports: ${missing.length} missing module(s):\n`);
  for (const item of missing) {
    console.error(`  ${item.file}\n    -> ${item.spec}`);
  }
  process.exit(1);
}

console.log(`check-resolved-imports: ok (${files.length} files scanned)`);
