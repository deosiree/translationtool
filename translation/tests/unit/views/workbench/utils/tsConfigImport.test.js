import { describe, expect, it } from "vitest";
import { resolveTsConfigSelection } from "@/views/workbench/utils/tsConfigImport";

describe("resolveTsConfigSelection", () => {
  it("只匹配 link=ts 的完整 title，并允许接口返回的 code 后缀", () => {
    const result = resolveTsConfigSelection(
      [
        { title: "graphic_g_file", link: "ts" },
        { title: "ignored", link: "dic" },
        { title: "qt", link: "ts" },
      ],
      [
        { label: "graphic_g_file_zh_CN.ts", value: "graphic_g_file_zh_CN.ts" },
        { label: "qt_en_US.ts", value: "qt_en_US.ts" },
        { label: "qt_ja.ts", value: "qt_ja.ts" },
        { label: "qt.ts", value: "qt.ts" },
        { label: "qta_en_US.ts", value: "qta_en_US.ts" },
        { label: "qtbase_ja.ts", value: "qtbase_ja.ts" },
        { label: "qtlocation_en_US.ts", value: "qtlocation_en_US.ts" },
        { label: "qt_help_en_US.ts", value: "qt_help_en_US.ts" },
        { label: "ignored.ts", value: "ignored.ts" },
        { label: "graphic_g_file.json", value: "graphic_g_file.json" },
        { label: "Graphic_g_file_zh_CN.ts", value: "Graphic_g_file_zh_CN.ts" },
      ],
      ["zh_CN", "en_US"],
    );

    expect(result).toEqual({
      modulePrefixes: ["graphic_g_file", "qt"],
      matchedFiles: ["graphic_g_file_zh_CN.ts", "qt_en_US.ts", "qt.ts"],
      missingNames: [],
    });
  });

  it("不把后续模块名当作相同 title 的语言后缀", () => {
    const result = resolveTsConfigSelection(
      [
        { title: "qt", link: "ts" },
        { title: "qtbase", link: "ts" },
      ],
      [
        { label: "qtbase_zh_CN.ts", value: "qtbase_zh_CN.ts" },
        { label: "qtlocation_en_US.ts", value: "qtlocation_en_US.ts" },
        { label: "qt_help_en_US.ts", value: "qt_help_en_US.ts" },
        { label: "qtbase_helper.tsx", value: "qtbase_helper.tsx" },
      ],
      ["zh_CN", "en_US"],
    );

    expect(result).toEqual({
      modulePrefixes: ["qt", "qtbase"],
      matchedFiles: ["qtbase_zh_CN.ts"],
      missingNames: ["qt"],
    });
  });

  it("逐个报告没有精确模块名及语言后缀匹配的配置项", () => {
    const result = resolveTsConfigSelection(
      [
        { title: "present", link: "ts" },
        { title: "absent", link: "ts" },
      ],
      [{ label: "present_ko.ts", value: "present_ko.ts" }],
      ["ko"],
    );

    expect(result.matchedFiles).toEqual(["present_ko.ts"]);
    expect(result.missingNames).toEqual(["absent"]);
  });

  it("支持对象值形式的配置并按 title 去重", () => {
    const result = resolveTsConfigSelection(
      {
        first: { title: "module", link: "ts" },
        duplicate: { title: "module", link: "ts" },
      },
      [{ label: "module_zh.ts", value: "module_zh.ts" }],
      ["zh"],
    );

    expect(result.modulePrefixes).toEqual(["module"]);
    expect(result.matchedFiles).toEqual(["module_zh.ts"]);
  });

  it("只接受 getLanguage 返回的原样 code，不推断相似格式", () => {
    const result = resolveTsConfigSelection(
      [{ title: "qt", link: "ts" }],
      [
        { label: "qt.ts", value: "qt.ts" },
        { label: "qt_en_US.ts", value: "qt_en_US.ts" },
        { label: "qt_ja.ts", value: "qt_ja.ts" },
        { label: "qt_en_us.ts", value: "qt_en_us.ts" },
        { label: "qt_x-1.ts", value: "qt_x-1.ts" },
        { label: "qta_en_US.ts", value: "qta_en_US.ts" },
      ],
      ["en_US", "x-1"],
    );

    expect(result.matchedFiles).toEqual([
      "qt.ts",
      "qt_en_US.ts",
      "qt_x-1.ts",
    ]);
    expect(result.missingNames).toEqual([]);
  });

  it("未由 getLanguage 返回的后缀不算匹配并列为缺失", () => {
    const result = resolveTsConfigSelection(
      [{ title: "module", link: "ts" }],
      [{ label: "module_ja.ts", value: "module_ja.ts" }],
      ["en_US"],
    );

    expect(result.matchedFiles).toEqual([]);
    expect(result.missingNames).toEqual(["module"]);
  });

  it.each([
    ["顶层 null", null],
    ["顶层字符串", "invalid"],
    ["配置项不是对象", [{ title: "module", link: "ts" }, null]],
    ["TS 项没有 title", [{ link: "ts" }]],
    ["TS 项的 title 为空", [{ title: "  ", link: "ts" }]],
    ["没有 TS 项", [{ title: "module", link: "dic" }]],
  ])("拒绝无效配置：%s", (_label, config) => {
    expect(() => resolveTsConfigSelection(config, [])).toThrow();
  });
});
