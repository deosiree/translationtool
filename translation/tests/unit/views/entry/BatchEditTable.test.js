import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick, reactive } from "vue";
import { Input, Table, Tooltip, message } from "ant-design-vue";
import { buildCol } from "@/components/ColumnFilter/columnBuilder.js";
import CustomModal from "@/components/modal/index.vue";
import BatchEditTable from "@/views/entry/createVersionModal/BatchEditTable.vue";
import SelectCols from "@/views/fileManage/selectCols.vue";

const selectableColumns = [
  { dataIndex: "index", title: "序号" },
  { dataIndex: "operation", title: "操作" },
  { dataIndex: "selection", title: "选择" },
  { dataIndex: "updateTime", title: "修改时间" },
  { dataIndex: "entry", title: "词条" },
  { dataIndex: "english", title: "英文翻译" },
];

let wrapper;

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));

  // jsdom 不支持伪元素样式，Ant Table 只用它测量滚动条尺寸。
  const getComputedStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element) => getComputedStyle(element));
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/**
 * 以模板标签名注册 Ant 组件，避免嵌套组件解析到全局测试占位。
 * @param {import('vue').App} app 测试应用。
 * @returns {void} 无返回值。
 */
function installAntTable(app) {
  app.component("a-table", Table);
  app.component("a-textarea", Input.TextArea);
  app.component("a-tooltip", Tooltip);
}

/**
 * 挂载包含真实 Ant Table 的批量编辑子表，使用生产序号列定义。
 * @param {Object} props 测试用的批量编辑属性。
 * @returns {import('@vue/test-utils').VueWrapper} 批量编辑表格测试包装器。
 */
function mountBatchTable(props) {
  const pagination = props.pagination ?? { current: 1, pageSize: 20 };
  return mount(BatchEditTable, {
    props: {
      columns: [
        buildCol({ label: "序号", value: "index" }, { pagination }),
        buildCol({ label: "词条", value: "entry" }),
        buildCol({ label: "英文翻译", value: "english" }),
        buildCol({ label: "操作", value: "operation" }),
      ],
      editableTextColumns: ["english"],
      scroll: { x: "max-content", y: 395 },
      pagination,
      ...props,
    },
    global: {
      plugins: [installAntTable],
      stubs: {
        "a-table": false,
        "a-pagination": false,
        "a-spin": false,
        "a-textarea": false,
        "a-tooltip": false,
      },
    },
  });
}

describe("BatchEditTable", () => {
  it("普通模式保持受控分页、序号偏移、文本提示组件和原生空态", async () => {
    const pagination = reactive({ current: 1, pageSize: 2 });
    wrapper = mountBatchTable({
      pagination,
      dataSource: [
        { id: "first", entry: "词条一", english: " First " },
        { id: "second", entry: "词条二" },
        { id: "third", entry: "词条三" },
      ],
    });

    const firstRow = wrapper.get('tr[data-row-key="first"]');
    expect(firstRow.get("td").text()).toBe("1");
    expect(firstRow.findAll(".cell-overflow-tooltip")[1].element.textContent).toBe(" First ");
    expect(firstRow.find("button").exists()).toBe(false);
    expect(wrapper.get('tr[data-row-key="second"]').classes()).toContain("table-striped");

    await wrapper.get(".ant-pagination-next").trigger("click");
    expect(wrapper.emitted("change")).toEqual([[expect.objectContaining({ current: 2, pageSize: 2 })]]);
    expect(wrapper.find('tr[data-row-key="third"]').exists()).toBe(false);

    pagination.current = 2;
    await nextTick();
    expect(wrapper.get('tr[data-row-key="third"]').get("td").text()).toBe("3");

    await wrapper.setProps({ dataSource: [] });
    expect(wrapper.find(".ant-table-placeholder .ant-empty").exists()).toBe(true);
  });

  it("按顶层行分页，在序号列展收整组，子行保持只读", async () => {
    const pagination = reactive({ current: 1, pageSize: 2 });
    const children = [
      { id: "child-a", entry: "重复词条 A", english: "原翻译 A" },
      { id: "child-b", entry: "重复词条 B", english: "原翻译 B" },
    ];
    wrapper = mountBatchTable({
      pagination,
      dataSource: [
        { id: 7, entry: "代表词条" },
        { id: "single", entry: "唯一词条", children: [{ id: "outside-group" }] },
        { id: "next-page", entry: "下一页词条" },
      ],
      childrenById: new Map([[7, children], ["7", [{ id: "other-group" }]]]),
      editableData: { "child-a": { english: "遗留草稿" } },
    });

    const representative = wrapper.get('tr[data-row-key="7"]');
    const expand = representative.get("td").get("button");
    expect(expand.attributes()).toMatchObject({
      type: "button",
      "aria-expanded": "false",
      "aria-label": "展开重复词条：代表词条",
    });
    expect(expand.element.tabIndex).toBe(0);
    expect(expand.get('svg[data-icon="caret-right"]').exists()).toBe(true);
    expect(wrapper.findAll("tbody tr[data-row-key]")).toHaveLength(2);
    const singleIndex = wrapper.get('tr[data-row-key="single"] td');
    expect(singleIndex.find("button").exists()).toBe(false);
    expect(singleIndex.get(".batch-edit-expand-placeholder").attributes("aria-hidden")).toBe("true");

    await expand.trigger("click");
    expect(expand.attributes("aria-expanded")).toBe("true");
    expect(expand.attributes("aria-label")).toBe("收起重复词条：代表词条");
    expect(expand.get('svg[data-icon="caret-down"]').exists()).toBe(true);
    const rows = wrapper.findAll("tbody tr[data-row-key]");
    expect(rows.map((row) => row.attributes("data-row-key"))).toEqual(["7", "child-a", "child-b", "single"]);
    expect(rows.map((row) => row.get("td").text())).toEqual(["1", "", "", "2"]);

    const childRow = wrapper.get('tr[data-row-key="child-a"]');
    expect(childRow.classes()).toContain("batch-edit-child-row");
    expect(childRow.get(".cell-overflow-tooltip:last-child").exists()).toBe(true);
    expect(childRow.text()).toContain("原翻译 A");
    expect(childRow.find("textarea, .editable-row-operations, button").exists()).toBe(false);
    await childRow.trigger("dblclick");
    await expand.trigger("dblclick");
    expect(wrapper.emitted("row-dblclick")).toBeUndefined();

    await expand.trigger("click");
    expect(expand.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find('tr[data-row-key="child-a"]').exists()).toBe(false);

    await expand.trigger("click");
    pagination.current = 2;
    await nextTick();
    expect(wrapper.findAll("tbody tr[data-row-key]").map((row) => row.attributes("data-row-key"))).toEqual(["next-page"]);
    expect(wrapper.get('tr[data-row-key="next-page"]').get("td").text()).toBe("3");
  });

  it("Ant 排序重建代表行后仍发出原工作行和原单元格事件参数", async () => {
    const representative = reactive({ id: "representative", entry: "Z 词条", english: "初始翻译" });
    wrapper = mountBatchTable({
      dataSource: [representative, { id: "earlier", entry: "A 词条" }],
      childrenById: new Map([["representative", [{ id: "copy", entry: "Z 重复词条" }]]]),
    });

    await wrapper.get(".ant-table-column-has-sorters").trigger("click");
    const rows = wrapper.findAll("tbody tr[data-row-key]");
    expect(rows.map((row) => row.attributes("data-row-key"))).toEqual(["earlier", "representative"]);
    expect(rows[1].get("td").text()).toBe("2");
    const row = rows[1];
    const edit = row.get(".row-edit-icon");
    const remove = row.get(".row-delete-icon");
    expect(edit.attributes("title")).toBe("编辑");
    expect(remove.attributes("title")).toBe("不编辑此词条");
    await edit.trigger("click");
    await remove.trigger("click");
    await row.get("td").trigger("dblclick");
    expect(wrapper.emitted("edit-row")[0][0]).toBe(representative);
    expect(wrapper.emitted("remove-row")[0][0]).toBe(representative);
    expect(wrapper.emitted("row-dblclick")[0][0]).toBe(representative);
    expect(wrapper.emitted("row-dblclick")[0][1]).toBeInstanceOf(MouseEvent);

    await wrapper.setProps({
      editableData: { representative: { english: "草稿" } },
      cellErrors: { representative: { english: "校验提示" } },
    });
    expect(row.get(".table-cell-editor-error").text()).toBe("校验提示");
    const textarea = row.get("textarea");
    expect(textarea.element.value).toBe("草稿");
    await textarea.setValue("新译文");
    await textarea.trigger("blur");
    const [value, inputRow, column] = wrapper.emitted("cell-input")[0];
    expect(value).toBe("新译文");
    expect(inputRow).toBe(representative);
    expect(column.dataIndex).toBe("english");
    expect(wrapper.emitted("cell-blur")[0][0]).toBe(representative);
    expect(wrapper.emitted("cell-blur")[0][1]).toBe(column);

    const confirm = row.get(".row-confirm-icon");
    const discard = row.get(".row-discard-icon");
    expect(confirm.attributes("title")).toBe("确认");
    expect(discard.attributes("title")).toBe("取消");
    await confirm.trigger("click");
    await discard.trigger("click");
    expect(wrapper.emitted("confirm-row")[0][0]).toBe(representative);
    expect(wrapper.emitted("discard-row")[0][0]).toBe(representative);
  });

  it("退出去重模式和收到新的去重结果后都恢复默认折叠", async () => {
    const childrenById = new Map([["representative", [{ id: "copy", entry: "重复词条" }]]]);
    wrapper = mountBatchTable({
      dataSource: [{ id: "representative", entry: "代表词条" }],
      childrenById,
    });
    await wrapper.get('button[aria-expanded="false"]').trigger("click");
    expect(wrapper.find('tr[data-row-key="copy"]').exists()).toBe(true);

    await wrapper.setProps({ childrenById: null });
    expect(wrapper.find("button[aria-expanded]").exists()).toBe(false);
    await wrapper.setProps({ childrenById });
    expect(wrapper.find('button[aria-expanded="false"]').exists()).toBe(true);
    expect(wrapper.find('tr[data-row-key="copy"]').exists()).toBe(false);

    await wrapper.get('button[aria-expanded="false"]').trigger("click");
    await wrapper.setProps({
      childrenById: new Map([["representative", [{ id: "new-copy", entry: "新的重复词条" }]]]),
    });
    expect(wrapper.find('button[aria-expanded="false"]').exists()).toBe(true);
    expect(wrapper.find('tr[data-row-key="new-copy"]').exists()).toBe(false);
  });
});

/**
 * 挂载真实弹窗包装与列选择表格，替换仅负责浮层渲染的组件。
 * @param {Object} [props={}] 弹窗的额外属性。
 * @returns {import('@vue/test-utils').VueWrapper} 列选择弹窗测试包装器。
 */
function mountSelectCols(props = {}) {
  return mount(SelectCols, {
    props: { columns: selectableColumns, ...props },
    global: {
      plugins: [installAntTable],
      stubs: {
        "a-table": false,
        "a-checkbox": false,
        "a-modal": {
          props: ["visible"],
          template: '<section v-if="visible"><slot /><slot name="footer" /></section>',
        },
        "a-spin": { template: "<div><slot /></div>" },
        "a-button": {
          props: ["loading"],
          template: '<button :data-loading="loading"><slot /></button>',
        },
      },
    },
  });
}

describe("SelectCols", () => {
  it("文件管理默认标题、字段排除和确认 / 关闭事件保持兼容", async () => {
    wrapper = mountSelectCols({ loading: true });
    await wrapper.setProps({ visible: true });

    expect(wrapper.getComponent(CustomModal).props("modalVisible")).toBe(true);
    expect(wrapper.get(".modalHeader .title").text()).toBe("去重导出");
    expect(wrapper.findAll("tbody tr[data-row-key]").map((row) => row.text())).toEqual([
      "词条", "英文翻译",
    ]);

    const confirm = wrapper.get('button[data-loading="true"]');
    expect(confirm.text()).toBe("确定");
    await confirm.trigger("click");
    expect(message.error).toHaveBeenCalledWith("请至少选择一列用于去重");
    expect(wrapper.emitted("confirm")).toBeUndefined();

    await wrapper.get('tr[data-row-key="entry"] input').setValue(true);
    await confirm.trigger("click");
    expect(wrapper.emitted("confirm")).toEqual([[["entry"]]]);
    expect(wrapper.emitted("update:visible")).toBeUndefined();

    await wrapper.get(".modalHeader .close").trigger("click");
    expect(wrapper.emitted("update:visible")).toEqual([[false]]);
  });

  it("批量编辑入口首次打开可全选，取消后重新打开时清空选择", async () => {
    wrapper = mountSelectCols({ visible: true, modalTitle: "选择去重字段" });

    expect(wrapper.get(".modalHeader .title").text()).toBe("选择去重字段");
    const table = wrapper.get('[aria-label="去重字段列表"]');
    await table.get("thead input").setValue(true);
    expect(table.findAll("tbody input:checked")).toHaveLength(2);

    await wrapper.findAll("button").find((button) => button.text() === "取消").trigger("click");
    expect(wrapper.emitted("update:visible")).toEqual([[false]]);
    expect(wrapper.emitted("confirm")).toBeUndefined();
    await wrapper.setProps({ visible: false });
    await wrapper.setProps({ visible: true });
    expect(wrapper.findAll("input:checked")).toHaveLength(0);
  });
});
