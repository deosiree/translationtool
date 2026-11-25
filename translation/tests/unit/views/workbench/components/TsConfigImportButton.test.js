import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent } from "vue";
import TsConfigImportButton from "@/views/workbench/components/TsConfigImportButton.vue";

const { errorMock, successMock, warningMock } = vi.hoisted(() => ({
  errorMock: vi.fn(),
  successMock: vi.fn(),
  warningMock: vi.fn(),
}));

vi.mock("ant-design-vue", () => ({
  message: {
    error: errorMock,
    success: successMock,
    warning: warningMock,
  },
}));

const ModalStub = defineComponent({
  name: "ModalStub",
  props: ["modalVisible", "modalTitle", "okDisabled", "okLoading"],
  emits: ["handleClose", "handleOK"],
  template: `
    <div v-if="modalVisible" class="config-modal">
      <h2>{{ modalTitle }}</h2>
      <slot />
      <button data-test="cancel" @click="$emit('handleClose')">取消</button>
      <button data-test="confirm" :disabled="okDisabled || okLoading" @click="$emit('handleOK')">确定</button>
    </div>
  `,
});

const ButtonStub = defineComponent({
  name: "ButtonStub",
  props: ["disabled", "loading", "type", "size", "ghost"],
  emits: ["click"],
  template: "<button :disabled='disabled' @click=\"$emit('click', $event)\"><slot name='icon' /><slot /></button>",
});

const TableStub = defineComponent({
  name: "TableStub",
  props: ["dataSource", "columns", "pagination", "rowKey", "size"],
  template:
    '<table><tbody><tr v-for="row in dataSource" :key="row.name"><td>{{ row.name }}</td></tr></tbody></table>',
});

/**
 * 挂载 TS 配置读取控件并替换其 UI 库外壳。
 * @param {Object} props 控件属性。
 * @returns {import("@vue/test-utils").VueWrapper} 控件包装器。
 */
function mountButton(props = {}) {
  return mount(TsConfigImportButton, {
    props: {
      options: [],
      languageCodes: ["zh_CN", "en_US", "zh", "en", "ko"],
      modelValue: [],
      ...props,
    },
    global: {
      stubs: {
        CustomModal: ModalStub,
        PlusOutlined: true,
        "a-button": ButtonStub,
        "a-form": true,
        "a-form-item": true,
        "a-upload": true,
        "a-table": TableStub,
      },
    },
  });
}

/**
 * 创建实现本地 File API 的轻量配置文件替身。
 * @param {string} contents 文件文本内容。
 * @param {string} name 文件名。
 * @returns {{name: string, text: import("vitest").Mock}} 本地配置文件替身。
 */
function makeFile(contents, name = "modules.json") {
  return {
    name,
    text: vi.fn().mockResolvedValue(contents),
  };
}

/**
 * 将选择的配置文件交给控件并等待异步解析完成。
 * @param {import("@vue/test-utils").VueWrapper} wrapper 控件包装器。
 * @param {Object} file 本地文件替身。
 * @returns {Promise<void>} 文件处理完成后结束。
 */
async function chooseFile(wrapper, file) {
  await wrapper.vm.handleFileChange({ file, fileList: [file] });
  await flushPromises();
}

describe("TsConfigImportButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("点击带加号的读取配置按钮后打开同一个确认弹窗", async () => {
    const wrapper = mountButton();

    expect(wrapper.find(".config-modal").exists()).toBe(false);
    await wrapper.find(".ts-config-import > button").trigger("click");

    expect(wrapper.find(".config-modal").exists()).toBe(true);
    expect(wrapper.find(".config-modal h2").text()).toBe("读取配置");
    expect(wrapper.find(".config-modal [data-test=confirm]").attributes("disabled")).toBeDefined();
    wrapper.unmount();
  });

  it("解析后在弹窗中列出缺失模块，取消不改变原选择", async () => {
    const wrapper = mountButton({
      options: [{ label: "present_zh.ts", value: "present_zh.ts" }],
      modelValue: ["previous.ts"],
    });
    await wrapper.find(".ts-config-import > button").trigger("click");
    await chooseFile(
      wrapper,
      makeFile(
        JSON.stringify([
          { title: "present", link: "ts" },
          { title: "missing-one", link: "ts" },
          { title: "missing-two", link: "ts" },
        ]),
      ),
    );

    expect(wrapper.find(".config-modal").exists()).toBe(true);
    expect(wrapper.find("table").text()).toContain("missing-one");
    expect(wrapper.find("table").text()).toContain("missing-two");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();

    await wrapper.find("[data-test=cancel]").trigger("click");

    expect(wrapper.find(".config-modal").exists()).toBe(false);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    expect(wrapper.props("modelValue")).toEqual(["previous.ts"]);
    wrapper.unmount();
  });

  it("确定后只应用匹配文件并提示未匹配模块", async () => {
    const wrapper = mountButton({
      options: [
        { label: "present_zh.ts", value: "present_zh.ts" },
        { label: "other.ts", value: "other.ts" },
      ],
    });
    await wrapper.find(".ts-config-import > button").trigger("click");
    await chooseFile(
      wrapper,
      makeFile(
        JSON.stringify([
          { title: "present", link: "ts" },
          { title: "missing", link: "ts" },
        ]),
      ),
    );

    await wrapper.find("[data-test=confirm]").trigger("click");

    expect(wrapper.emitted("update:modelValue")).toEqual([
      [["present_zh.ts"]],
    ]);
    expect(warningMock).toHaveBeenCalledWith(
      expect.stringContaining("missing"),
    );
    expect(wrapper.find(".config-modal").exists()).toBe(false);
    wrapper.unmount();
  });

  it("全部模块缺失时仍可确认空选择并列出全部前缀", async () => {
    const wrapper = mountButton({
      options: [{ label: "unrelated.ts", value: "unrelated.ts" }],
      modelValue: ["previous.ts"],
    });
    await wrapper.find(".ts-config-import > button").trigger("click");
    await chooseFile(
      wrapper,
      makeFile(
        JSON.stringify([
          { title: "missing-one", link: "ts" },
          { title: "missing-two", link: "ts" },
        ]),
      ),
    );

    expect(wrapper.find("table").text()).toContain("missing-one");
    expect(wrapper.find("table").text()).toContain("missing-two");
    await wrapper.find("[data-test=confirm]").trigger("click");

    expect(wrapper.emitted("update:modelValue")).toEqual([[[]]]);
    expect(warningMock).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it("无缺失时显示匹配结果，确认后才更新文件选择", async () => {
    const wrapper = mountButton({
      options: [
        { label: "module_zh.ts", value: "module_zh.ts" },
        { label: "module_en.ts", value: "module_en.ts" },
      ],
    });
    await wrapper.find(".ts-config-import > button").trigger("click");
    await chooseFile(
      wrapper,
      makeFile(JSON.stringify([{ title: "module", link: "ts" }])),
    );

    expect(wrapper.find("table").exists()).toBe(false);
    expect(wrapper.find(".ts-config-import__summary").text()).toContain("匹配到 2 个 TS 文件");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();

    await wrapper.find("[data-test=confirm]").trigger("click");

    expect(wrapper.emitted("update:modelValue")).toEqual([
      [["module_zh.ts", "module_en.ts"]],
    ]);
    expect(successMock).toHaveBeenCalledWith("已选择 2 个 TS 文件");
    expect(warningMock).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("配置匹配仅使用父级传入的语言 code", async () => {
    const wrapper = mountButton({
      options: [
        { label: "qt_en_US.ts", value: "qt_en_US.ts" },
        { label: "qt_ja.ts", value: "qt_ja.ts" },
        { label: "qta_en_US.ts", value: "qta_en_US.ts" },
      ],
      languageCodes: ["en_US"],
    });
    await wrapper.find(".ts-config-import > button").trigger("click");
    await chooseFile(
      wrapper,
      makeFile(JSON.stringify([{ title: "qt", link: "ts" }])),
    );

    expect(wrapper.find(".ts-config-import__summary").text()).toContain(
      "匹配到 1 个 TS 文件",
    );
    await wrapper.find("[data-test=confirm]").trigger("click");

    expect(wrapper.emitted("update:modelValue")).toEqual([
      [["qt_en_US.ts"]],
    ]);
    wrapper.unmount();
  });

  it("读取失败或 JSON 无效时不启用确认且不更新选择", async () => {
    const wrapper = mountButton({ modelValue: ["previous.ts"] });
    await wrapper.find(".ts-config-import > button").trigger("click");
    const invalidFile = makeFile("{invalid");
    await chooseFile(wrapper, invalidFile);

    expect(errorMock).toHaveBeenCalledWith("JSON 配置格式错误");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    expect(wrapper.find("[data-test=confirm]").attributes("disabled")).toBeDefined();

    errorMock.mockClear();
    invalidFile.text.mockRejectedValueOnce(new Error("read failed"));
    await chooseFile(wrapper, invalidFile);

    expect(errorMock).toHaveBeenCalledWith("配置文件读取失败");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    wrapper.unmount();
  });

  it("只接受 JSON 文件并阻止默认上传", async () => {
    const wrapper = mountButton();
    await wrapper.find(".ts-config-import > button").trigger("click");

    expect(wrapper.vm.beforeUpload()).toBe(false);
    await chooseFile(wrapper, makeFile("{}", "modules.txt"));

    expect(errorMock).toHaveBeenCalledWith("请选择 JSON 格式的文件");
    expect(wrapper.vm.selectionResult).toBe(null);
    wrapper.unmount();
  });
});
