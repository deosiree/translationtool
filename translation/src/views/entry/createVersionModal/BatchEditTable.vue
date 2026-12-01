<template>
  <TableViewport
    v-model:expandedRowKeys="expandedRowKeys"
    class="ant-table-striped table-cell-overflow"
    adaptive-columns
    :columns="tableColumns"
    :data-source="tableRows"
    :scroll="scroll"
    :pagination="pagination"
    :loading="loading"
    :row-class-name="getRowClassName"
    :custom-row="getRowProps"
    :children-column-name="groupChildrenKey"
    :expand-icon-column-index="indexColumnPosition"
    :expand-icon="renderExpandButton"
    row-key="id"
    bordered
    @change="$emit('change', $event)"
  >
    <template #bodyCell="{ column, record, text }">
      <template v-if="editableTextColumns.includes(column.dataIndex)">
        <TableCellTextArea
          v-if="editableRowsById.has(record.id) && editableData[record.id]"
          :value="editableData[record.id][column.dataIndex] ?? ''"
          :error-message="cellErrors[record.id]?.[column.dataIndex]"
          @update:value="forwardCellInput($event, record, column)"
          @blur="emitRowEvent('cell-blur', record, column)"
        />
        <span
          v-else-if="!editableRowsById.has(record.id) && cellErrors[record.id]?.[column.dataIndex]"
          class="batch-edit-child-error"
          :title="`待同步译文：${cellErrors[record.id][column.dataIndex]}`"
        >
          <CellOverflowTooltip :content="text || '校验未通过'" />
        </span>
        <CellOverflowTooltip v-else :content="text" />
      </template>
      <template v-else-if="column.dataIndex === 'operation'">
        <div v-if="editableRowsById.has(record.id)" class="editable-row-operations">
          <template v-if="editableData[record.id]">
            <CheckOutlined
              class="row-confirm-icon"
              style="color: #369fff; margin-left: 8px; cursor: pointer"
              title="确认"
              @click="emitRowEvent('confirm-row', record)"
            />
            <CloseOutlined
              class="row-discard-icon"
              style="color: red; margin-left: 8px; cursor: pointer"
              title="取消"
              @click="emitRowEvent('discard-row', record)"
            />
          </template>
          <template v-else>
            <EditOutlined
              class="row-edit-icon"
              style="color:#369FFF;font-size:16px;cursor:pointer"
              title="编辑"
              @click.stop="emitRowEvent('edit-row', record)"
              @dblclick.stop
            />
            <DeleteOutlined
              class="row-delete-icon"
              style="color:#369FFF;font-size:16px;margin-left:8px;cursor:pointer"
              title="不编辑此词条"
              @click.stop="emitRowEvent('remove-row', record)"
              @dblclick.stop
            />
          </template>
        </div>
      </template>
      <CellOverflowTooltip
        v-else-if="column.dataIndex && column.dataIndex !== 'index'"
        :content="formatCellText(text)"
      />
    </template>
  </TableViewport>
</template>

<script>
import { computed, defineComponent, h, ref, watch } from "vue";
import {
  CaretDownOutlined, CaretRightOutlined, CheckOutlined, CloseOutlined, DeleteOutlined, EditOutlined,
} from "@ant-design/icons-vue";
import TableViewport from "@/components/table/TableViewport/TableViewport.vue";
import TableCellTextArea from "@/components/table/TableCellTextArea/TableCellTextArea.vue";
import CellOverflowTooltip from "@/components/table/CellOverflowTooltip/CellOverflowTooltip.vue";
import { formatCellText } from "@/components/table/cellText";

const GROUP_CHILDREN_KEY = "__batchEditGroupChildren";

export default defineComponent({
  name: "BatchEditTable",
  components: {
    CheckOutlined,
    CloseOutlined,
    DeleteOutlined,
    EditOutlined,
    TableViewport,
    TableCellTextArea,
    CellOverflowTooltip,
  },
  props: {
    columns: { type: Array, default: () => [] },
    dataSource: { type: Array, default: () => [] },
    childrenById: { type: Map, default: null },
    scroll: { type: Object, default: () => ({}) },
    pagination: { type: Object, default: () => ({}) },
    loading: { type: Boolean, default: false },
    editableTextColumns: { type: Array, default: () => [] },
    editableData: { type: Object, default: () => ({}) },
    cellErrors: { type: Object, default: () => ({}) },
  },
  emits: [
    "change",
    "cell-input",
    "cell-blur",
    "edit-row",
    "confirm-row",
    "discard-row",
    "remove-row",
    "row-dblclick",
  ],
  /**
   * 准备表格的展示数据、展开状态和工作行事件。
   * @param {Object} props 父组件传入的列定义、工作行和编辑状态。
   * @param {import('vue').SetupContext} context 组件事件上下文。
   * @returns {Object} 表格模板依赖的状态和方法。
   */
  setup(props, { emit }) {
    const expandedRowKeys = ref([]);

    /**
     * 新的聚合结果或退出聚合模式时，清掉上一次的展开记录。
     * @param {void} none 无参数。
     * @returns {void} 无返回值。
     */
    function resetExpandedRows() {
      expandedRowKeys.value = [];
    }

    watch(() => props.childrenById, resetExpandedRows);

    /**
     * 按原始 ID 索引父组件传入的可编辑工作行。
     * @param {void} none 无参数。
     * @returns {Map} 原始 ID 到工作行的映射。
     */
    const editableRowsById = computed(() => new Map(props.dataSource.map((row) => [row.id, row])));

    /**
     * 仅为含子行的代表行生成树形展示数据，原工作行和原子行保持不变。
     * @param {void} none 无参数。
     * @returns {Object[]} 可按顶层行分页的 Ant Table 数据。
     */
    const tableRows = computed(() => {
      if (!props.childrenById) return props.dataSource;

      return props.dataSource.map((row) => {
        const children = props.childrenById.get(row.id);
        return children?.length ? { ...row, [GROUP_CHILDREN_KEY]: children } : row;
      });
    });

    /**
     * 找到序号列的位置，让展开按钮复用现有列布局。
     * @param {void} none 无参数。
     * @returns {number} 序号列下标，缺失时为 -1。
     */
    const indexColumnPosition = computed(() => props.columns.findIndex((column) => column.dataIndex === "index"));

    /**
     * 聚合时只调整序号列的行索引，仍由原列渲染器处理页码偏移。
     * @param {void} none 无参数。
     * @returns {Object[]} 供 Ant Table 渲染的列定义。
     */
    const tableColumns = computed(() => {
      if (!props.childrenById || indexColumnPosition.value === -1) return props.columns;

      const columns = [...props.columns];
      const indexColumn = columns[indexColumnPosition.value];
      const { customRender } = indexColumn;
      columns[indexColumnPosition.value] = {
        ...indexColumn,
        /**
         * 跳过重复子行；Ant Table 的 renderIndex 是页内顶层行索引。
         * @param {Object} cell Ant Table 的单元格渲染参数。
         * @returns {*} 顶层序号或空单元格。
         */
        customRender(cell) {
          if (!editableRowsById.value.has(cell.record.id)) return null;
          return customRender ? customRender({ ...cell, index: cell.renderIndex }) : cell.value;
        },
      };
      return columns;
    });

    /**
     * 为重复组渲染三角展收按钮，并给同列的普通行保留对齐位置。
     * @param {Object} options Ant Table 展开图标的渲染参数。
     * @returns {import('vue').VNode|null} 展收按钮、占位或空节点。
     */
    function renderExpandButton({ expandable, expanded, record, onExpand }) {
      if (!editableRowsById.value.has(record.id)) return null;
      if (!expandable) return h("span", { class: "batch-edit-expand-placeholder", "aria-hidden": "true" });

      const action = expanded ? "收起" : "展开";
      const icon = expanded ? CaretDownOutlined : CaretRightOutlined;
      return h("button", {
        type: "button",
        class: "batch-edit-expand-button",
        "aria-expanded": expanded,
        "aria-label": `${action}重复词条：${record.entry || record.id}`,
        /**
         * 展收当前组，避免将按钮点击传给表格行。
         * @param {MouseEvent} event 原生点击事件。
         * @returns {void} 无返回值。
         */
        onClick(event) {
          event.stopPropagation();
          onExpand(record, event);
        },
        /**
         * 双击展收按钮时不进入词条编辑。
         * @param {MouseEvent} event 原生双击事件。
         * @returns {void} 无返回值。
         */
        onDblclick(event) {
          event.stopPropagation();
        },
      }, [h(icon, { "aria-hidden": "true" })]);
    }

    /**
     * 把行操作、失焦和双击事件转交父组件，始终携带原工作行。
     * @param {string} eventName 要发送的事件名。
     * @param {Object} record Ant Table 中的展示行。
     * @param {...*} args 单元格列定义或双击事件等附加参数。
     * @returns {void} 无返回值。
     */
    function emitRowEvent(eventName, record, ...args) {
      const row = editableRowsById.value.get(record.id);
      if (row) emit(eventName, row, ...args);
    }

    /**
     * 转交翻译单元格输入，保持输入值、原工作行、列定义的参数顺序。
     * @param {string} value 当前输入的文本。
     * @param {Object} record Ant Table 中的展示行。
     * @param {Object} column 编辑中的列定义。
     * @returns {void} 无返回值。
     */
    function forwardCellInput(value, record, column) {
      const row = editableRowsById.value.get(record.id);
      if (row) emit("cell-input", value, row, column);
    }

    /**
     * 为可编辑工作行绑定双击入口。
     * @param {Object} record Ant Table 中的展示行。
     * @returns {Object} Ant Table 使用的行事件。
     */
    function getRowProps(record) {
      if (!editableRowsById.value.has(record.id)) return {};
      return {
        /**
         * 把双击事件及工作行转交父组件。
         * @param {MouseEvent} event 原生双击事件。
         * @returns {void} 无返回值。
         */
        onDblclick(event) {
          emitRowEvent("row-dblclick", record, event);
        },
      };
    }

    /**
     * 为子行应用灰显样式，为其他行保留表格条纹。
     * @param {Object} record Ant Table 中的展示行。
     * @param {number} index 当前页的行索引。
     * @returns {string|null} 子行或奇数行样式类。
     */
    function getRowClassName(record, index) {
      if (!editableRowsById.value.has(record.id)) return "batch-edit-child-row";
      return index % 2 === 1 ? "table-striped" : null;
    }

    return {
      editableRowsById,
      emitRowEvent,
      expandedRowKeys,
      formatCellText,
      forwardCellInput,
      getRowClassName,
      getRowProps,
      groupChildrenKey: GROUP_CHILDREN_KEY,
      indexColumnPosition,
      renderExpandButton,
      tableColumns,
      tableRows,
    };
  },
});
</script>

<style lang="less" scoped>
.editable-row-operations {
  display: flex;
  align-items: center;
  justify-content: center;
}

:deep(.batch-edit-child-row > td.ant-table-cell) {
  background-color: #f5f5f5;
  color: #595959;
}

.batch-edit-child-error {
  color: #a8071a;
  text-decoration: underline dotted;
}

:deep(.batch-edit-expand-button),
:deep(.batch-edit-expand-placeholder) {
  display: inline-flex;
  width: 20px;
  height: 20px;
  margin-inline-end: 4px;
  vertical-align: middle;
}

:deep(.batch-edit-expand-button) {
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 2px;
  color: inherit;
  background: transparent;
  font-size: 14px;
  cursor: pointer;
}

:deep(.batch-edit-expand-button:focus-visible) {
  outline: 2px solid #096dd9;
}
</style>
