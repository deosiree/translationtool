/**
 * 将 JSON 顶层数组或对象值转换为配置项列表并校验记录形状。
 * @param {unknown} configData JSON.parse 产生的配置数据。
 * @returns {Array<Record<string, unknown>>} 配置项列表。
 */
function normalizeConfigItems(configData) {
  let items;
  if (Array.isArray(configData)) {
    items = configData;
  } else if (configData && typeof configData === "object") {
    items = Object.values(configData);
  } else {
    throw new Error("JSON 配置必须是数组或对象");
  }

  if (
    items.some(
      (item) => !item || typeof item !== "object" || Array.isArray(item),
    )
  ) {
    throw new Error("JSON 配置包含无效的配置项");
  }

  return items;
}

/**
 * 判断文件名是否为模块本身，或带有接口返回 code 的模块 TS 文件。
 * 只接受 `${moduleTitle}.ts` 或 `${moduleTitle}_${code}.ts`；code 原样、区分大小写匹配。
 * @param {string} fileName 当前候选文件名。
 * @param {string} moduleTitle 配置项中的完整模块名。
 * @param {Set<string>} languageCodes `/translate/getLanguage` 响应中的 code 集合。
 * @returns {boolean} 文件名精确符合模块名与接口 code 时返回 true。
 */
function matchesTsModuleFile(fileName, moduleTitle, languageCodes) {
  if (fileName === `${moduleTitle}.ts`) return true;

  const languagePrefix = `${moduleTitle}_`;
  if (!fileName.startsWith(languagePrefix) || !fileName.endsWith(".ts")) {
    return false;
  }

  const languageCode = fileName.slice(languagePrefix.length, -3);
  return languageCodes.has(languageCode);
}

/**
 * 按完整模块名及语言后缀匹配当前可选 TS 文件并返回匹配项与缺失项。
 * @param {unknown} configData JSON.parse 产生的配置数据。
 * @param {Array<{label: string, value: string}>} fileOptions 当前 TS 文件选项。
 * @param {string[]} languageCodes `/translate/getLanguage` 响应中的 code 列表。
 * @returns {{modulePrefixes: string[], matchedFiles: string[], missingNames: string[]}} 解析后的模块名、匹配文件与缺失模块。
 */
export function resolveTsConfigSelection(configData, fileOptions, languageCodes = []) {
  const items = normalizeConfigItems(configData);
  const tsItems = items.filter((item) => item.link === "ts");
  if (tsItems.length === 0) {
    throw new Error("JSON 配置中没有可用的 TS 模块");
  }

  const modulePrefixes = [];
  const prefixSet = new Set();
  for (const item of tsItems) {
    if (typeof item.title !== "string" || item.title.trim() === "") {
      throw new Error("TS 模块 title 必须是非空字符串");
    }
    if (!prefixSet.has(item.title)) {
      prefixSet.add(item.title);
      modulePrefixes.push(item.title);
    }
  }

  const files = (Array.isArray(fileOptions) ? fileOptions : [])
    .map((option) => option?.value)
    .filter((value) => typeof value === "string" && value.endsWith(".ts"));
  const languageCodeSet = new Set(
    (Array.isArray(languageCodes) ? languageCodes : []).filter(
      (code) => typeof code === "string" && code.length > 0,
    ),
  );
  const matchedFiles = [];
  const fileSet = new Set();
  for (const fileName of files) {
    if (
      modulePrefixes.some((moduleTitle) =>
        matchesTsModuleFile(fileName, moduleTitle, languageCodeSet),
      ) &&
      !fileSet.has(fileName)
    ) {
      fileSet.add(fileName);
      matchedFiles.push(fileName);
    }
  }

  const missingNames = modulePrefixes.filter(
    (moduleTitle) =>
      !files.some((fileName) =>
        matchesTsModuleFile(fileName, moduleTitle, languageCodeSet),
      ),
  );

  return { modulePrefixes, matchedFiles, missingNames };
}
