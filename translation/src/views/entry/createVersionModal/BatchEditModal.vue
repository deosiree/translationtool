<template>
  <!-- 批量编辑：独立于已选词条；预翻译结果写回同表 -->
  <CustomModal
    modalTitle="批量编辑"
    modalWidth="90%"
    :modalVisible="visible"
    :fullFlag="true"
    :showCancel="true"
    cancelText="取消"
    okText="保存"
    :okLoading="loading"
    :okDisabled="deduplicateVisible || preTranslateFormVisible"
    @handleClose="onCancel"
    @handleOK="onSave"
    @afterClose="onAfterClose"
    @setTableHeight="setTableHeight"
  >
    <div style="width:100%;height:515px">
      <div class="table">
        <div class="toolbar">
          <a-input-search
            v-model:value="keyword"
            allow-clear
            placeholder="关键字搜索"
            style="width: 280px"
          />
          <div class="toolbar-right">
            <ColumnFilter
              v-model="checkedColumn"
              :columns="columnSettingsList"
              col-pref-name="colPref-batchEditModal"
              :normal-width="200"
              :need-filter="false"
              @change="syncColumnsFromPref"
            />
            <RulesDropdown :options="rulesOptions" @update:options="rulesOptions = $event" />
          </div>
        </div>
        <a-config-provider :locale="locale">
          <BatchEditTable
            :columns="columns"
            :data-source="filteredDataSource"
            :children-by-id="childrenById"
            :scroll="tableHeight"
            :pagination="pagination"
            :loading="busy"
            :editable-text-columns="editableTextColumns"
            :editable-data="editableData"
            :cell-errors="cellErrors"
            @change="onTableChange"
            @cell-input="onCellInput"
            @cell-blur="onCellBlur"
            @edit-row="startEditRow"
            @confirm-row="rowConfirm"
            @discard-row="rowDiscard"
            @remove-row="removeFromEdit"
            @row-dblclick="handleRowDblclick"
          />
        </a-config-provider>
      </div>
    </div>
    <template v-slot:leftBottomBtn>
      <a-button v-if="childrenById" :disabled="busy" @click="confirmCancelDeduplicate">
        取消去重
      </a-button>
      <a-button v-else :disabled="busy || !dataSource.length" @click="openDeduplicateFields">
        去重
      </a-button>
      <a-button type="primary" :disabled="busy || !dataSource.length" @click="openPreTranslateForm">
        预翻译
      </a-button>
    </template>
  </CustomModal>
  <SelectCols
    :visible="deduplicateVisible"
    :loading="busy"
    :columns="deduplicateColumns"
    modal-title="选择去重字段"
    @update:visible="onDeduplicateVisibilityChange"
    @confirm="onDeduplicateConfirm"
  />
  <PreTranslateForm
    :visible="preTranslateFormVisible"
    :loading="busy"
    @handleClose="preTranslateFormVisible = false"
    @submit="onPreTranslateSubmit"
  />
</template>

<script>
import CustomModal from "@/components/modal/index.vue";
import RulesDropdown from "@/components/Dropdown/rulesDropdown.vue";
import ColumnFilter from "@/components/ColumnFilter/ColumnFilter.vue";
import SelectCols from "@/views/fileManage/selectCols.vue";
import BatchEditTable from "./BatchEditTable.vue";
import PreTranslateForm from "./PreTranslateForm.vue";
import zh_CN from "ant-design-vue/es/locale/zh_CN";
import { message, Modal } from "ant-design-vue";
import { cloneDeep } from "lodash-es";
import commonParam, { entryAllCols, entryPresets } from "@/constants/commonParam.js";
import {
  applyTable,
  syncColumnsFromPref as applyTableColumnsFromPref,
} from "@/components/ColumnFilter";
import { setModalAriaHidden } from "@/utils/domUtils";
import { withLoading, isLoading } from "@/composables/useLoading";
import { exportDeduplicatedData as groupEntryInfos } from "@/http/api/entryManage";
import {
  applyCell,
  getMethods,
  onEditableCellInput,
  openSetEdit,
  cancelEdit,
  revalidateEditingRows,
} from "@/utils/validationUtils.js";
import { usePreTranslateEdit } from "@/views/entry/composables/usePreTranslateEdit.js";
import { confirmRow, getChangedSaveFields } from "@/views/entry/composables/useSaveFlow.js";
import { copyFlatEntry, resolveBatchEditGroups } from "@/views/entry/composables/batchEditGroups.js";

const { execute, cancelAll, save, discardRow } = usePreTranslateEdit();

/** 关键字匹配时跳过的非标量 / 内部字段 */
const KEYWORD_SKIP_KEYS = new Set(["children"]);
// 这些展示列没有对应的分组接口字段。
const NON_GROUPABLE_COLUMNS = new Set([
  "maxByte", "foreignMaxByte", "creator", "createTime", "isLatestVersion",
  "repeatEntryId", "environmentRemark",
]);

/**
 * 判断记录字段值是否包含关键字（大小写不敏感）。
 * @param {*} value
 * @param {string} kwLower
 * @returns {boolean}
 */
function valueMatchesKeyword(value, kwLower) {
  if (value == null || value === "") return false;
  if (typeof value === "object") return false;
  return String(value).toLowerCase().includes(kwLower);
}

/**
 * 记录（含可选编辑草稿）是否命中关键字。
 * @param {Object} record
 * @param {Object|undefined} editRow
 * @param {string} kwLower
 * @returns {boolean}
 */
function recordMatchesKeyword(record, editRow, kwLower) {
  for (const key of Object.keys(record || {})) {
    if (KEYWORD_SKIP_KEYS.has(key)) continue;
    if (valueMatchesKeyword(record[key], kwLower)) return true;
  }
  if (editRow) {
    for (const key of Object.keys(editRow)) {
      if (KEYWORD_SKIP_KEYS.has(key) || key === "id") continue;
      if (valueMatchesKeyword(editRow[key], kwLower)) return true;
    }
  }
  return false;
}

export default {
  name: "BatchEditModal",
  components: {
    CustomModal,
    BatchEditTable,
    RulesDropdown,
    ColumnFilter,
    SelectCols,
    PreTranslateForm,
  },
  emits: ["update:visible", "handleClose", "saved", "refresh"],
  props: {
    visible: { type: Boolean, default: false },
    /** 已选词条快照，打开时克隆为工作表 */
    entries: { type: Array, default: () => [] },
    classifyLimit: { type: Object, default: () => ({}) },
    /** 祖先词条列表勾选的校验规则；打开时克隆为会话副本 */
    rulesOptionsProp: { type: Array, default: null },
  },
  data() {
    return {
      locale: zh_CN,
      tableHeight: { x: "max-content", y: 395 },
      columns: [],
      columnSettingsList: [],
      checkedColumn: [],
      pagination: {
        pageSizeOptions: ["20", "50", "100"],
        defaultPageSize: 20,
        total: 0,
        current: 1,
        pageSize: 20,
        showTotal: (total) => `共 ${total} 条`,
      },
      dataSource: [],
      originalRows: [],
      childrenById: null,
      retryFieldsById: new Map(),
      deduplicateVisible: false,
      editableData: {},
      rules: {},
      cellErrors: {},
      preTranslateSnapshot: null,
      reviewActive: false,
      _pendingOk: null,
      fieldsNeedSave: ["entry", ...commonParam.langValList],
      rulesOptions: commonParam.rulesOptions.map((item) => ({ ...item })),
      busy: false,
      preTranslateFormVisible: false,
      keyword: "",
    };
  },
  computed: {
    editableTextColumns() {
      return commonParam.langValList;
    },
    loading() {
      return this.busy;
    },
    /**
     * 将批量编辑中的可展示列限制为分组接口可识别的字段。
     * @param {void} none 无输入参数。
     * @returns {Object[]} 可传给去重字段选择弹窗的列。
     */
    deduplicateColumns() {
      return this.columns.filter(({ dataIndex }) => !NON_GROUPABLE_COLUMNS.has(dataIndex));
    },
    /**
     * 关键字过滤后的展示数据；保存/预翻译仍用完整 dataSource。
     * @param {void} none 无输入参数。
     * @returns {Object[]}
     */
    filteredDataSource() {
      const kw = (this.keyword || "").trim().toLowerCase();
      if (!kw) return this.dataSource;
      const matches = (row) => recordMatchesKeyword(row, this.editableData[row.id], kw);
      return this.dataSource.filter((row) =>
        matches(row) || this.childrenById?.get(row.id)?.some((child) =>
          recordMatchesKeyword(child, undefined, kw)
        )
      );
    },
  },
  watch: {
    visible: {
      immediate: true,
      handler(open) {
        if (open) {
          setModalAriaHidden(this, document);
          this.bootstrap();
        }
      },
    },
    rulesOptions: {
      deep: true,
      async handler() {
        await revalidateEditingRows(this);
      },
    },
  },
  methods: {
    /**
     * 以外层已选词条初始化批量编辑会话及表格列。
     * @param {void} none 无输入参数。
     * @returns {void}
     */
    bootstrap() {
      this.originalRows = cloneDeep(this.entries);
      if (Array.isArray(this.rulesOptionsProp) && this.rulesOptionsProp.length) {
        this.rulesOptions = this.rulesOptionsProp.map((item) => ({ ...item }));
      } else {
        this.rulesOptions = commonParam.rulesOptions.map((item) => ({
          ...item,
        }));
      }
      this.restoreOriginalRows();
    },
    /**
     * 还原全部原始工作行和已确认的保存结果，清理当前草稿与分组。
     * @param {void} none 无输入参数。
     * @returns {void}
     */
    restoreOriginalRows() {
      cancelAll(this);
      this.dataSource = cloneDeep(this.originalRows);
      this.preTranslateSnapshot = this.originalRows;
      this.childrenById = null;
      this.retryFieldsById.clear();
      this.deduplicateVisible = false;
      this.preTranslateFormVisible = false;
      this.keyword = "";
      this.pagination.current = 1;
      applyTable(this, {
        allCols: entryAllCols,
        preset: entryPresets.createVersion,
        ctx: {
          pagination: this.pagination,
          translationSort: {
            fields: commonParam.langValList,
            editableData: this.editableData,
          },
        },
        colPrefName: "colPref-batchEditModal",
        normalWidth: 200,
        needFilter: false,
      });
    },
    /**
     * 打开复用的去重字段选择弹窗。
     * @param {void} none 无输入参数。
     * @returns {void}
     */
    openDeduplicateFields() {
      if (this.busy || !this.dataSource.length) return;
      this.deduplicateVisible = true;
      setModalAriaHidden(this, document);
    },
    /**
     * 接收字段选择框的可见状态，分组请求期间保持弹窗打开。
     * @param {boolean} visible 弹窗目标可见状态。
     * @returns {void}
     */
    onDeduplicateVisibilityChange(visible) {
      if (!this.busy) this.deduplicateVisible = visible;
    },
    /**
     * 按当前工作表中各原词条的已保存字段分组，确认响应完整后切换去重模式。
     * @param {string[]} attributes 用户选择的字段。
     * @returns {Promise<void>} 分组请求完成后返回。
     */
    async onDeduplicateConfirm(attributes) {
      if (this.busy || !this.deduplicateVisible || !attributes.length) return;
      const rows = this.dataSource;
      this.busy = true;
      try {
        const originalById = new Map(this.originalRows.map((row) => [row.id, row]));
        const originals = rows.map(({ id }) => originalById.get(id));
        const response = await groupEntryInfos({ attributes }, originals.map(copyFlatEntry));
        if (!this.visible || this.dataSource !== rows) return;
        const groups = resolveBatchEditGroups(originals, response?.data?.notReplicatedEntryInfos);
        const children = [...groups.values()].flat();
        const workRowsById = new Map(rows.map((row) => [row.id, row]));
        const hasUnsavedChildren = children.some((original) => {
          const { id } = original;
          const edited = { ...workRowsById.get(id), ...this.editableData[id] };
          return getChangedSaveFields(original, edited, this.fieldsNeedSave).length > 0;
        });
        if (hasUnsavedChildren) {
          this.deduplicateVisible = false;
          const discard = await this.confirmDiscardChildChanges();
          if (!discard || !this.visible || this.dataSource !== rows) return;
        }
        for (const { id } of children) {
          delete this.editableData[id];
          delete this.cellErrors[id];
          delete this.rules[id];
        }
        this.childrenById = groups;
        this.dataSource = rows.filter(({ id }) => groups.has(id));
        this.preTranslateSnapshot = this.originalRows;
        this.pagination.current = 1;
        this.deduplicateVisible = false;
      } catch (error) {
        if (this.visible && this.dataSource === rows) {
          message.error(`去重失败：${error?.message || "无法获取词条分组"}`);
        }
      } finally {
        this.busy = false;
      }
    },
    /**
     * 在折叠有改动的子行前征得确认；关闭确认框时保留当前工作表。
     * @param {void} none 无输入参数。
     * @returns {Promise<boolean>} 仅用户选择「是」时为 true。
     */
    confirmDiscardChildChanges() {
      return new Promise((resolve) => {
        Modal.confirm({
          title: "丢弃重复子行的未保存改动？",
          content: "去重后只能编辑代表行。选择「是」将丢弃子行的未保存改动；选择「否」返回当前工作表。",
          okText: "是",
          cancelText: "否",
          autoFocusButton: "cancel",
          onOk: () => resolve(true),
          afterClose: () => resolve(false),
        });
      });
    },
    /**
     * 在用户明确确认后取消去重并恢复原始工作表。
     * @param {void} none 无输入参数。
     * @returns {void}
     */
    confirmCancelDeduplicate() {
      const groups = this.childrenById;
      if (!groups || this.busy) return;
      Modal.confirm({
        title: "确认取消去重？",
        content: "将恢复全部原始词条，保留已保存的结果；未保存的修改会丢弃。",
        okText: "是",
        cancelText: "否",
        autoFocusButton: "cancel",
        onOk: () => {
          if (this.visible && !this.busy && this.childrenById === groups) this.restoreOriginalRows();
        },
      });
    },
    syncColumnsFromPref() {
      applyTableColumnsFromPref(this);
    },
    openPreTranslateForm() {
      if (!this.dataSource.length) {
        message.warn("没有可编辑词条，无法预翻译！");
        return;
      }
      this.preTranslateFormVisible = true;
    },
    /**
     * 预翻译当前工作表；去重模式的数据源只包含代表行。
     * @param {Object} config 预翻译语种及优先级配置。
     * @returns {Promise<void>} 本轮预翻译完成后返回。
     */
    async onPreTranslateSubmit(config) {
      this.preTranslateFormVisible = false;
      if (this.busy) return;
      if (!this.dataSource.length) {
        message.warn("没有可编辑词条，无法预翻译！");
        return;
      }
      this.busy = true;
      try {
        await withLoading(async () => {
          await execute(this, {
            ...config,
            grouped: this.childrenById !== null,
            verifyMethods: getMethods(this),
          });
        });
      } catch (err) {
        message.error("预翻译失败！", err?.message);
      } finally {
        this.busy = false;
      }
    },
    /**
     * 写入翻译草稿，并立即应用当前单元格的校验规则。
     * @param {string} value 输入的译文。
     * @param {Object} record 当前编辑行。
     * @param {Object} column 当前编辑列。
     * @returns {Promise<void>} 校验完成后返回。
     */
    async onCellInput(value, record, column) {
      if (this.busy || !this.editableData[record.id]) return;
      onEditableCellInput(this, record.id, column.dataIndex, value);
      await applyCell(this, record.id, column.dataIndex);
    },
    async onCellBlur(record, column) {
      if (!this.editableData[record.id]) return;
      await applyCell(this, record.id, column.dataIndex);
    },
    /**
     * 同步 Ant Design Table 的当前页与每页条数，保持受控分页可切换。
     * @param {Object} pagination 表格变更事件返回的分页状态。
     * @returns {void} 无返回值。
     */
    onTableChange(pagination = {}) {
      this.pagination.current = pagination.current || 1;
      this.pagination.pageSize = pagination.pageSize || this.pagination.pageSize;
    },
    /**
     * 为顶层工作行创建独立的编辑草稿。
     * @param {Object} record 表格传入的工作行。
     * @returns {Promise<void>} 草稿初始化完成后返回。
     */
    async startEditRow(record) {
      if (this.busy || this.editableData[record.id]) return;
      await openSetEdit(record, this.editableTextColumns, this);
    },
    /**
     * 判断双击目标是否属于交互控件。
     * @param {EventTarget} target
     * @returns {boolean}
     */
    isInteractiveRowTarget(target) {
      if (!target || typeof target.closest !== "function") return false;
      return !!target.closest(
        "button, input, textarea, select, a, .ant-btn, .ant-select, .ant-checkbox-wrapper, .ant-input, .editable-row-operations"
      );
    },
    /**
     * 双击行进入编辑态。
     * @param {Object} record
     * @param {MouseEvent} event
     * @returns {Promise<void>}
     */
    async handleRowDblclick(record, event) {
      if (this.busy) return;
      if (this.editableData[record.id]) return;
      if (this.isInteractiveRowTarget(event?.target)) return;
      await this.startEditRow(record);
    },
    /**
     * 校验并确认行内草稿，留待底部保存统一提交。
     * @param {Object} record 当前编辑行。
     * @returns {void}
     */
    rowConfirm(record) {
      if (!this.busy) confirmRow(this, record);
    },
    /**
     * 取消当前工作行的编辑草稿。
     * @param {Object} record 当前编辑行。
     * @returns {void}
     */
    rowDiscard(record) {
      if (this.busy) return;
      discardRow(this, record);
      this.retryFieldsById.delete(record.id);
      for (const { id } of this.childrenById?.get(record.id) || []) {
        delete this.cellErrors[id];
      }
    },
    /**
     * 将一条普通行或代表行及其组员移出本次编辑。
     * @param {Object} record 被移出的顶层工作行。
     * @returns {void}
     */
    removeFromEdit(record) {
      if (this.busy) return;
      const id = record.id;
      this.dataSource = this.dataSource.filter((r) => r.id !== id);
      const children = this.childrenById?.get(id) || [];
      this.childrenById?.delete(id);
      this.retryFieldsById.delete(id);
      for (const memberId of [id, ...children.map((row) => row.id)]) {
        cancelEdit(this, memberId);
        delete this.cellErrors[memberId];
        delete this.rules[memberId];
      }
    },
    /**
     * 关闭工作表并丢弃会话草稿。
     * @param {void} none 无输入参数。
     * @returns {void}
     */
    onCancel() {
      if (this.busy || this.deduplicateVisible || this.preTranslateFormVisible) return;
      cancelAll(this);
      this.$emit("update:visible", false);
      this.$emit("handleClose");
    },
    /**
     * 清除筛选并跳转到首个仍在编辑态的词条。
     * @param {void} none 无输入参数。
     * @returns {void} 无返回值。
     */
    revealFirstEditingRow() {
      const index = this.dataSource.findIndex((record) => this.editableData[record.id]);
      if (index < 0) return;
      this.keyword = "";
      this.pagination.current = Math.floor(index / this.pagination.pageSize) + 1;
    },
    /**
     * 保存有效词条，并保留、定位未通过校验或接口保存失败的行。
     * @param {void} none 无输入参数。
     * @returns {Promise<void>} 保存流程完成后返回。
     */
    async onSave() {
      if (this.busy || this.deduplicateVisible || this.preTranslateFormVisible || isLoading()) return;
      this.busy = true;
      try {
        const result = await withLoading(() => save(this, {
          childrenById: this.childrenById,
          retryFieldsById: this.retryFieldsById,
          originalRows: this.originalRows,
        }));
        if (this.childrenById) {
          this.childrenById = result.childrenById;
          this.retryFieldsById = result.retryFieldsById;
        }
        if (result.savedRecords.length) {
          const savedById = new Map(result.savedRecords.map((row) => [row.id, row]));
          this.originalRows = this.originalRows.map((row) => savedById.get(row.id) ?? row);
        }
        if (!result.allPassed && !result.savedRecords.length) {
          this.revealFirstEditingRow();
          return;
        }
        const allDone = result.remainingCount === 0 &&
          result.failedCount === 0 && result.validationFailedCount === 0;
        this.$emit("saved", {
          savedRecords: result.savedRecords,
          remainingIds: result.remainingIds ?? result.remaining.map(({ id }) => id),
          allDone,
        });
        this.$emit("refresh");
        if (allDone) {
          this.$emit("update:visible", false);
          this.$emit("handleClose");
        } else {
          this.revealFirstEditingRow();
        }
      } finally {
        this.busy = false;
      }
    },
    /**
     * 弹窗退场后释放本次编辑会话的数据。
     * @param {void} none 无输入参数。
     * @returns {void}
     */
    onAfterClose() {
      if (this.visible) return;
      cancelAll(this);
      this.dataSource = [];
      this.originalRows = [];
      this.childrenById = null;
      this.retryFieldsById.clear();
      this.deduplicateVisible = false;
      this.keyword = "";
      this.preTranslateFormVisible = false;
    },
    setTableHeight(height, type) {
      if (type === "full") this.tableHeight.y = height - 150;
      else if (type === "reduce") this.tableHeight.y = 395;
    },
  },
};
</script>

<style lang="less" scoped>
.table {
  width: 100%;
  margin-top: 5px;
  position: relative;
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
