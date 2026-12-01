<template>
  <CustomModal
    :modalVisible="visible"
    :okLoading="loading"
    :modalTitle="modalTitle"
    modal-width="min(500px, 90%, calc(100% - 32px))"
    body-height="auto"
    wrap-class-name="deduplicate-selector-modal"
    @handleClose="handleClose"
    @handleOK="handleOK"
  >
    <p class="deduplicate-hint">至少选一项。所选字段的值都相同，才会聚合到同一组。</p>
    <div class="deduplicate-fields" role="region" aria-label="聚合字段列表" tabindex="0">
      <a-table
        :columns="tableColumns"
        :data-source="availableColumns"
        :row-selection="rowSelection"
        :pagination="false"
        table-layout="fixed"
        size="small"
        bordered
      />
    </div>
  </CustomModal>
</template>

<script setup>
import { computed, ref, shallowRef, watch } from "vue";
import { message } from "ant-design-vue";
import CustomModal from "@/components/modal/index.vue";

const props = defineProps({
  visible: { type: Boolean, default: false },
  modalTitle: { type: String, default: "聚合导出" },
  loading: { type: Boolean, default: false },
  columns: { type: Array, default: () => [] },
});
const emit = defineEmits(["update:visible", "confirm"]);

const tableColumns = [{ title: "字段名称", dataIndex: "title", key: "title" }];
const excludedColumns = ["operation", "selection", "index", "updateTime"];
const availableColumns = shallowRef([]);
const selectedColumns = ref([]);
const rowSelection = computed(() => ({
  columnWidth: 42,
  selectedRowKeys: selectedColumns.value,
  onChange: updateSelection,
}));

watch(() => props.visible, initializeSelection, { immediate: true });

/**
 * 打开弹窗时提取可参与聚合的业务字段，并开始一次新的选择。
 * @param {boolean} open 弹窗是否可见。
 * @returns {void} 无返回值。
 */
function initializeSelection(open) {
  if (!open) return;
  availableColumns.value = props.columns
    .filter(({ dataIndex }) => dataIndex && !excludedColumns.includes(dataIndex))
    .map(({ dataIndex, title }) => ({ key: dataIndex, title }));
  selectedColumns.value = [];
}

/**
 * 更新单选或全选后的已选字段。
 * @param {Array} keys 字段的原列键。
 * @returns {void} 无返回值。
 */
function updateSelection(keys) {
  selectedColumns.value = keys;
}

/**
 * 通知调用方关闭字段弹窗。
 * @param {void} none 无参数。
 * @returns {void} 无返回值。
 */
function handleClose() {
  emit("update:visible", false);
}

/**
 * 校验至少选择一项，并把所选字段交给调用方聚合。
 * @param {void} none 无参数。
 * @returns {void} 无返回值。
 */
function handleOK() {
  if (!selectedColumns.value.length) {
    message.error("请至少选择一列用于聚合");
    return;
  }
  emit("confirm", selectedColumns.value);
}
</script>

<style scoped>
.deduplicate-hint {
  flex: none;
  margin: 0 0 8px;
  color: #595959;
  font-size: 13px;
  overflow-wrap: anywhere;
}

.deduplicate-fields {
  min-height: 0;
  max-height: 300px;
  overflow-y: auto;
}

.deduplicate-fields:focus-visible {
  outline: 2px solid #096dd9;
  outline-offset: -2px;
}

.deduplicate-fields :deep(.ant-table-cell) {
  white-space: normal;
  overflow-wrap: anywhere;
}

.deduplicate-fields :deep(.ant-table-thead > tr > th) {
  position: sticky;
  top: 0;
  z-index: 1;
}

</style>

<style lang="less">
.deduplicate-selector-modal {
  // 让标题、随宽度换行的说明和页脚先占所需空间，剩余高度留给列表。
  .ant-modal-content,
  .ant-modal-body,
  .modalContent,
  .ant-spin-nested-loading,
  .ant-spin-container {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .ant-modal-content {
    max-height: calc(100vh - 24px);
    border-radius: 8px;
  }

  .modalContent {
    height: auto;
    overflow: hidden;
  }

  .modalHeader,
  .ant-modal-footer {
    flex: none;
  }
}
</style>
