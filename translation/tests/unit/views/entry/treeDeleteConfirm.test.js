import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import {
  Button,
  Checkbox,
  Col,
  ConfigProvider,
  Dropdown,
  Menu,
  message,
  Modal,
  Row,
  Tooltip,
  Tree,
} from "ant-design-vue";
import EntryIndex from "@/views/entry/index.vue";
import { deleteEntryClassfy, getClassTree } from "@/http/api/entryManage";
import { getLangDirImportTaskState } from "@/http/api/backendInfo";
import { createAdminUserStoreMock } from "../../testUtils/userStoreMock";

vi.mock("@/http/api/entryManage", () => ({
  getClassTree: vi.fn(() => Promise.resolve({ data: { list: [] } })),
  deleteEntryClassfy: vi.fn(() =>
    Promise.resolve({
      code: 200,
      type: "OK",
      data: "删除词条分类成功",
      message: null,
    })
  ),
}));

vi.mock("@/http/api/product", () => ({
  getUserProduct: vi.fn(() => Promise.resolve({ data: { read: 1 } })),
}));

vi.mock("@/http/api/backendInfo", () => ({
  getLangDirImportTaskState: vi.fn(() =>
    Promise.resolve({ data: { state: "0" } })
  ),
  getEntrysourceListByClassfyTaskState: vi.fn(() =>
    Promise.resolve({ data: { state: "0" } })
  ),
}));

const treeFixture = [
  {
    key: "department-node",
    title: "公共库",
    type: "department",
    children: [
      {
        key: "classify-node",
        title: "分类 A",
        type: "classify",
        children: [],
      },
    ],
  },
];

/**
 * 等待树加载并触发真实 Ant Design Vue Tree 的节点右键菜单。
 * @param {Object} wrapper 词条管理组件包装器。
 * @param {string} title 目标分类标题。
 * @returns {Promise<Element>} 已打开的真实菜单项。
 */
async function openDeleteMenu(wrapper, title = "分类 A") {
  await flushPromises();
  let treeNode = wrapper
    .findAll(".ant-tree-node-content-wrapper")
    .find((node) => node.text().includes(title));
  if (!treeNode) {
    wrapper.find(".ant-tree-switcher").element.click();
    await flushPromises();
    await nextTick();
    treeNode = wrapper
      .findAll(".ant-tree-node-content-wrapper")
      .find((node) => node.text().includes(title));
  }
  if (!treeNode) throw new Error(wrapper.html());
  treeNode.element.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 30,
      clientY: 40,
    })
  );
  await flushPromises();
  await nextTick();
  const menuItem = [
    ...document.body.querySelectorAll(".ant-menu-item, .ant-dropdown-menu-item"),
  ].find((item) => item.textContent.includes("删除"));
  if (!menuItem) throw new Error(document.body.innerHTML.slice(-3000));
  return menuItem;
}

/**
 * 创建一个可独立控制异步响应时机的 Promise。
 * @returns {Object} Promise 与 resolve、reject 控制器。
 */
function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

/**
 * 构造真实 Tree 右键处理器使用的事件形状。
 * @param {string} key 节点 ID。
 * @returns {Object} Ant Design Vue Tree 右键事件。
 */
function treeRightClickEvent(key) {
  const dataRef = { key, title: key, type: "classify", children: [] };
  return {
    node: { key, dataRef },
    event: { clientX: 12, clientY: 24 },
  };
}

describe("词条管理左树删除确认", () => {
  let wrapper;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Modal, "confirm");
    window.matchMedia =
      window.matchMedia ||
      (() => ({
        matches: false,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
    getClassTree.mockResolvedValue({ data: { list: treeFixture } });
    deleteEntryClassfy.mockResolvedValue({
      code: 200,
      type: "OK",
      data: "删除词条分类成功",
      message: null,
    });
    document.body.innerHTML = "";
  });

  afterEach(async () => {
    wrapper?.unmount();
    wrapper = null;
    Modal.destroyAll();
    await nextTick();
    await flushPromises();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-confirm")).toBeNull()
    );
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  /**
   * 挂载词条管理页面并使用真实树、下拉菜单和菜单组件。
   * @param {boolean} admin 是否启用管理员权限。
   * @param {Set<string>} departmentOps 当前部门能力集合。
   * @returns {Object} 已挂载的页面包装器。
   */
  function mountEntry(admin = true, departmentOps = new Set()) {
    const store = createAdminUserStoreMock();
    store.$store.state.admin = admin;
    wrapper = mount(EntryIndex, {
      attachTo: document.body,
      global: {
        mocks: {
          $store: store.$store,
          $currentDepartment: { ops: departmentOps },
        },
        stubs: {
          "a-button": Button,
          "a-checkbox": Checkbox,
          "a-config-provider": ConfigProvider,
          "a-modal": Modal,
          "a-row": Row,
          "a-col": Col,
          "a-tooltip": Tooltip,
          "a-tree": Tree,
          "a-dropdown": Dropdown,
          "a-menu": Menu,
          "a-menu-item": Menu.Item,
          ProductEntry: true,
          ProductVersion: true,
          CommonEntry: true,
          ClassifyModal: true,
          ProductAuthorityModal: true,
          UpdateModal: true,
          CreateBranchModal: true,
        },
      },
    });
    return wrapper;
  }

  it("树节点、空白和真实菜单分别阻止原生右键，外部区域不阻止", async () => {
    const mounted = mountEntry();
    expect(mounted.vm.$store.state.admin).toBe(true);
    const menuItem = await openDeleteMenu(mounted);
    const treeArea = mounted.find(".productTree").element;

    const nodeEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    mounted.find(".ant-tree-node-content-wrapper").element.dispatchEvent(nodeEvent);
    const blankEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    treeArea.dispatchEvent(blankEvent);
    const menuEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    menuItem.dispatchEvent(menuEvent);
    const outsideEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(outsideEvent);

    expect(nodeEvent.defaultPrevented).toBe(true);
    expect(blankEvent.defaultPrevented).toBe(true);
    expect(menuEvent.defaultPrevented).toBe(true);
    expect(outsideEvent.defaultPrevented).toBe(false);
  });

  it.each(["text", "padding"])("点击删除菜单%s打开真实确认框，取消不请求", async (target) => {
    const mounted = mountEntry();
    const menuItem = await openDeleteMenu(mounted);
    const clickTarget =
      target === "text" ? menuItem.querySelector("span") || menuItem : menuItem;
    clickTarget.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();
    expect(mounted.vm.treeDeleteConfirmModal).toBeTruthy();

    expect(Modal.confirm).toHaveBeenCalledTimes(1);
    expect(Modal.confirm.mock.calls[0][0]).toMatchObject({
      title: "确认删除",
      content: "删除后无法恢复，确定要删除吗？",
    });
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-confirm")).toBeTruthy()
    );
    const modal = document.body.querySelector(".ant-modal-confirm");
    expect(modal.textContent).toContain("删除后无法恢复");
    expect(deleteEntryClassfy).not.toHaveBeenCalled();
    const cancelButton = [...modal.querySelectorAll("button")].find((button) =>
      button.textContent.replace(/\s/g, "").includes("取消")
    );
    if (!cancelButton) throw new Error(modal.outerHTML);
    cancelButton.click();
    await flushPromises();
    expect(deleteEntryClassfy).not.toHaveBeenCalled();
    expect(mounted.vm.treeContextmenu.visible).toBe(false);
  });

  it("页面卸载会关闭真实删除确认框且不能再提交", async () => {
    const mounted = mountEntry();
    const menuItem = await openDeleteMenu(mounted);
    menuItem.click();
    await nextTick();
    const onOk = Modal.confirm.mock.calls[0][0].onOk;

    mounted.unmount();
    wrapper = null;
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-confirm")).toBeNull()
    );
    await onOk();

    expect(deleteEntryClassfy).not.toHaveBeenCalled();
  });

  it("真实 Modal 取消后与删除成功后都能在同页重新打开", async () => {
    const mounted = mountEntry();
    await flushPromises();
    mounted.vm.treeData[0].children.push({
      key: "classify-node-2",
      title: "分类 B",
      type: "classify",
      children: [],
    });
    await nextTick();

    const firstMenuItem = await openDeleteMenu(mounted);
    firstMenuItem.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-confirm")).toBeTruthy()
    );
    const firstCancel = [...
      document.body.querySelectorAll(".ant-modal-confirm button")
    ].find((button) => button.textContent.replace(/\s/g, "").includes("取消"));
    if (!firstCancel) throw new Error(document.body.innerHTML);
    firstCancel.click();
    await vi.waitFor(() =>
      expect(mounted.vm.treeDeleteConfirmModal).toBeNull()
    );
    expect(deleteEntryClassfy).not.toHaveBeenCalled();

    const secondMenuItem = await openDeleteMenu(mounted, "分类 B");
    secondMenuItem.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-confirm")).toBeTruthy()
    );
    document.body
      .querySelector(".ant-modal-confirm .ant-btn-primary")
      .click();
    await vi.waitFor(() =>
      expect(mounted.vm.treeDeleteConfirmModal).toBeNull()
    );
    expect(deleteEntryClassfy).toHaveBeenCalledTimes(1);
    expect(deleteEntryClassfy).toHaveBeenCalledWith(["classify-node-2"]);

    const thirdMenuItem = await openDeleteMenu(mounted);
    thirdMenuItem.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-confirm")).toBeTruthy()
    );
    expect(Modal.confirm).toHaveBeenCalledTimes(3);
    expect(deleteEntryClassfy).toHaveBeenCalledTimes(1);
    const thirdCancel = [...
      document.body.querySelectorAll(".ant-modal-confirm button")
    ].find((button) => button.textContent.replace(/\s/g, "").includes("取消"));
    if (!thirdCancel) throw new Error(document.body.innerHTML);
    thirdCancel.click();
  });

  it("先存在的无关 Dropdown 不影响删除项，确认只删固定 ID 并刷新一次", async () => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<div class="ant-dropdown ant-dropdown-hidden">无关浮层</div>'
    );
    const mounted = mountEntry();
    const menuItem = await openDeleteMenu(mounted);
    menuItem.click();
    await nextTick();
    expect(Modal.confirm).toHaveBeenCalledTimes(1);
    expect(Modal.confirm.mock.calls[0][0].content).toContain("删除后无法恢复");
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-confirm")).toBeTruthy()
    );
    const modal = document.body.querySelector(".ant-modal-confirm");
    expect(modal).toBeTruthy();
    expect(modal.textContent).toContain("删除后无法恢复");
    mounted.vm.treeContextmenu.node = {
      key: "changed-node",
      type: "product",
    };
    const confirm = Modal.confirm.mock.calls[0][0].onOk;
    const deleteResponse = createDeferred();
    deleteEntryClassfy.mockReturnValueOnce(deleteResponse.promise);
    modal.querySelector(".ant-btn-primary").click();
    expect(deleteEntryClassfy).toHaveBeenCalledTimes(1);
    const duplicateWhilePending = confirm();
    expect(deleteEntryClassfy).toHaveBeenCalledTimes(1);
    deleteResponse.resolve({
      code: 200,
      type: "OK",
      data: "删除词条分类成功",
      message: null,
    });
    await duplicateWhilePending;
    await flushPromises();
    await flushPromises();
    await confirm();

    expect(deleteEntryClassfy).toHaveBeenCalledTimes(1);
    expect(deleteEntryClassfy).toHaveBeenCalledWith(["classify-node"]);
    expect(getClassTree).toHaveBeenCalledTimes(2);
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it("Mock 树也必须确认后才能本地删除", async () => {
    const mounted = mountEntry();
    await flushPromises();
    mounted.vm.treeData = treeFixture;
    mounted.vm.useMockClassTree = true;
    mounted.vm.requestDeleteClassify("classify-node", "classify");
    expect(mounted.vm.treeData[0].children).toHaveLength(1);
    expect(deleteEntryClassfy).not.toHaveBeenCalled();
    expect(Modal.confirm).toHaveBeenCalledTimes(1);

    await Modal.confirm.mock.calls[0][0].onOk();
    Modal.confirm.mock.results[0].value.destroy();
    expect(mounted.vm.treeData[0].children).toHaveLength(0);
    expect(deleteEntryClassfy).not.toHaveBeenCalled();
  });

  it("点击其他浮层按外部点击处理并关闭树菜单", async () => {
    const mounted = mountEntry();
    await openDeleteMenu(mounted);
    const otherOverlay = document.createElement("div");
    otherOverlay.className = "ant-dropdown";
    otherOverlay.addEventListener("click", (event) => event.stopPropagation());
    document.body.append(otherOverlay);
    otherOverlay.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();

    expect(mounted.vm.treeContextmenu.visible).toBe(false);
    otherOverlay.remove();
  });

  it("点击自动写库复选框会更新状态且不关闭菜单", async () => {
    const mounted = mountEntry(true, new Set(["needIP"]));
    await openDeleteMenu(mounted);
    const checkbox = document.body.querySelector(".ant-checkbox-input");
    expect(checkbox).toBeTruthy();
    checkbox.click();
    await flushPromises();

    expect(mounted.vm.autoWriteMap["classify-node"]).toBe(true);
    expect(mounted.vm.treeContextmenu.visible).toBe(true);
    mounted.vm.toggleAutoWrite("classify-node", false);
  });

  it("挂载和卸载使用同一捕获阶段外部点击监听", async () => {
    const addListener = vi.spyOn(document, "addEventListener");
    const removeListener = vi.spyOn(document, "removeEventListener");
    const mounted = mountEntry();
    await flushPromises();
    const handler = mounted.vm.hideTreeContextmenu;
    expect(addListener).toHaveBeenCalledWith("click", handler, true);

    mounted.unmount();
    wrapper = null;
    expect(removeListener).toHaveBeenCalledWith("click", handler, true);
  });

  it("并发右键只由最新发起的右键拥有菜单与分类状态", async () => {
    const mounted = mountEntry();
    await flushPromises();
    const deferredById = {
      nodeA: createDeferred(),
      nodeB: createDeferred(),
    };
    getLangDirImportTaskState.mockImplementation(({ id }) =>
      deferredById[id].promise
    );

    const requestA = mounted.vm.rightClickTree(treeRightClickEvent("nodeA"));
    const requestB = mounted.vm.rightClickTree(treeRightClickEvent("nodeB"));
    deferredById.nodeB.resolve({ data: { state: "0" } });
    await flushPromises();
    expect(mounted.vm.treeContextmenu.node.key).toBe("nodeB");
    expect(mounted.vm.selectedTreeKeys).toEqual(["nodeB"]);

    deferredById.nodeA.resolve({ data: { state: "1" } });
    await requestB;
    await requestA;
    await flushPromises();
    expect(mounted.vm.treeContextmenu.node.key).toBe("nodeB");
    expect(mounted.vm.selectedTreeKeys).toEqual(["nodeB"]);
    expect(mounted.vm.createbranchStatus).toBe("未执行");
  });

  it("分类状态查询挂起时删除菜单仍可打开真实确认框", async () => {
    const mounted = mountEntry();
    const branchStatus = createDeferred();
    getLangDirImportTaskState.mockReturnValue(branchStatus.promise);

    const menuItem = await openDeleteMenu(mounted);
    expect(mounted.vm.treeContextmenu.visible).toBe(true);
    expect(menuItem.textContent).toContain("删除");
    menuItem.click();
    await nextTick();

    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-confirm")).toBeTruthy()
    );
    expect(deleteEntryClassfy).not.toHaveBeenCalled();
    const modal = document.body.querySelector(".ant-modal-confirm");
    const cancelButton = [...modal.querySelectorAll("button")].find((button) =>
      button.textContent.replace(/\s/g, "").includes("取消")
    );
    if (!cancelButton) throw new Error(modal.outerHTML);
    cancelButton.click();
    branchStatus.resolve({ data: { state: "0" } });
    await flushPromises();
    expect(deleteEntryClassfy).not.toHaveBeenCalled();
  });

  it("其他节点的展开状态不覆盖当前右键菜单状态", async () => {
    const mounted = mountEntry();
    const currentStatus = createDeferred();
    const expandedStatus = createDeferred();
    getLangDirImportTaskState.mockImplementation(({ id }) =>
      id === "nodeB" ? currentStatus.promise : expandedStatus.promise
    );

    await mounted.vm.rightClickTree(treeRightClickEvent("nodeB"));
    mounted.vm.onExpandTree([], {
      expanded: true,
      node: {
        dataRef: { key: "nodeA", type: "classify" },
      },
    });
    expandedStatus.resolve({
      data: { state: "2", productIDs: ["old-product"] },
    });
    await flushPromises();

    expect(mounted.vm.treeContextmenu.node.key).toBe("nodeB");
    expect(mounted.vm.createbranchStatus).toBe("未执行");
    expect(Modal.confirm).not.toHaveBeenCalled();

    currentStatus.resolve({ data: { state: "1" } });
    await flushPromises();
    expect(mounted.vm.createbranchStatus).toBe("执行中");
    expect(mounted.vm.treeContextmenu.node.key).toBe("nodeB");
  });

  it.each(["显式关闭", "外部关闭"])("等待时%s使待完成右键失效", async (closeType) => {
    const mounted = mountEntry();
    await flushPromises();
    const deferred = createDeferred();
    getLangDirImportTaskState.mockReturnValue(deferred.promise);
    const pendingRequest = mounted.vm.rightClickTree(
      treeRightClickEvent("nodeA")
    );
    await Promise.resolve();

    if (closeType === "显式关闭") {
      mounted.vm.hideTreeContextmenu();
    } else {
      const outsideOverlay = document.createElement("div");
      outsideOverlay.addEventListener("click", (event) => event.stopPropagation());
      document.body.append(outsideOverlay);
      outsideOverlay.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      outsideOverlay.remove();
    }

    deferred.resolve({ data: { state: "0" } });
    await pendingRequest;
    expect(mounted.vm.treeContextmenu.visible).toBe(false);
  });

  it("禁止节点与非管理员不会创建确认框", async () => {
    const mounted = mountEntry(false);
    await flushPromises();
    await mounted.vm.requestDeleteClassify("department-node", "department");
    await mounted.vm.requestDeleteClassify("common-node", "common");
    await mounted.vm.requestDeleteClassify("classify-node", "classify");
    expect(Modal.confirm).not.toHaveBeenCalled();
    expect(deleteEntryClassfy).not.toHaveBeenCalled();
  });

  it("实际挂载的管理菜单隐藏 department/common 删除项并不向非管理员显示", async () => {
    const admin = mountEntry(true);
    await flushPromises();
    for (const node of [
      { key: "department-node", type: "department" },
      { key: "common-node", type: "common" },
    ]) {
      admin.vm.treeContextmenu.node = node;
      admin.vm.treeContextmenu.visible = true;
      await nextTick();
      await flushPromises();
      expect(
        [...document.body.querySelectorAll(".ant-dropdown-menu-item")].some(
          (item) => item.textContent.includes("删除")
        )
      ).toBe(false);
    }
    admin.unmount();
    wrapper = null;
    document.body.innerHTML = "";

    const nonAdmin = mountEntry(false);
    await flushPromises();
    nonAdmin.vm.treeContextmenu.node = {
      key: "classify-node",
      type: "classify",
    };
    nonAdmin.vm.treeContextmenu.visible = true;
    await nextTick();
    await flushPromises();
    expect(document.body.querySelector(".ant-dropdown")).toBeNull();
  });

  it("业务失败和传输失败各自反馈且不刷新", async () => {
    const mounted = mountEntry();
    deleteEntryClassfy.mockResolvedValueOnce({
      code: 200,
      type: "OK",
      data: "删除失败,该词条分类下的产品存在未完成的任务",
      message: null,
    });
    await mounted.vm.deleteClassify("classify-node");
    expect(getClassTree).toHaveBeenCalledTimes(1);
    expect(message.error).toHaveBeenCalledTimes(1);
    expect(message.error).toHaveBeenLastCalledWith(
      "删除失败,该词条分类下的产品存在未完成的任务"
    );

    deleteEntryClassfy.mockRejectedValueOnce({
      status: 200,
      data: { code: "400", message: "业务失败" },
    });
    await mounted.vm.deleteClassify("classify-node");
    expect(message.error).toHaveBeenCalledTimes(1);

    deleteEntryClassfy.mockRejectedValueOnce({
      status: 500,
      data: { code: 500, message: "已由拦截器提示的 HTTP 拒绝" },
    });
    await mounted.vm.deleteClassify("classify-node");
    expect(message.error).toHaveBeenCalledTimes(1);

    deleteEntryClassfy.mockRejectedValueOnce({
      isAxiosError: true,
      status: 500,
      message: "Request failed with status code 500",
      response: {
        status: 500,
        data: { message: "HTTP 失败" },
      },
    });
    await mounted.vm.deleteClassify("classify-node");
    expect(getClassTree).toHaveBeenCalledTimes(1);
    expect(message.error).toHaveBeenCalledTimes(2);
    expect(message.error).toHaveBeenLastCalledWith("HTTP 失败");

    deleteEntryClassfy.mockRejectedValueOnce(new Error("Network Error"));
    await mounted.vm.deleteClassify("classify-node");
    expect(getClassTree).toHaveBeenCalledTimes(1);
    expect(message.error).toHaveBeenCalledTimes(3);

    deleteEntryClassfy.mockResolvedValueOnce({
      code: 205,
      type: "UNAUTHORIZED",
      data: null,
      message: "登录已过期，请重新登录！",
    });
    await mounted.vm.deleteClassify("classify-node");
    expect(getClassTree).toHaveBeenCalledTimes(1);
    expect(message.error).toHaveBeenCalledTimes(3);
  });
});
