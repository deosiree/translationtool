<template>
  <div class="ts-config-import">
    <a-button
      type="primary"
      ghost
      size="small"
      :disabled="disabled"
      @click="openModal"
    >
      <template #icon>
        <PlusOutlined />
      </template>
      读取配置
    </a-button>

    <CustomModal
      :modalVisible="visible"
      modalTitle="读取配置"
      modalWidth="640px"
      bodyHeight="auto"
      bodyMaxHeight="60vh"
      :okDisabled="!selectionResult || isReading"
      :okLoading="isReading"
      @handleClose="closeModal"
      @handleOK="confirmSelection"
    >
      <div class="ts-config-import__content">
        <a-form layout="vertical">
          <a-form-item label="配置文件">
            <a-upload
              accept=".json,application/json"
              :file-list="fileList"
              :before-upload="beforeUpload"
              :max-count="1"
              @change="handleFileChange"
              @remove="handleRemove"
            >
              <a-button type="primary" size="small">选择 JSON 文件</a-button>
            </a-upload>
          </a-form-item>
        </a-form>

        <div v-if="selectionResult" class="ts-config-import__preview">
          <div class="ts-config-import__summary">
            匹配到 {{ selectionResult.matchedFiles.length }} 个 TS 文件
            <span v-if="selectionResult.missingNames.length">
              ，{{ selectionResult.missingNames.length }} 个模块未找到
            </span>
            <span v-else>，确认后将替换当前选择</span>
          </div>
          <a-table
            v-if="selectionResult.missingNames.length"
            size="small"
            :data-source="selectionResult.missingNames.map((name) => ({ name }))"
            :columns="missingColumns"
            :pagination="false"
            row-key="name"
          />
        </div>
      </div>
    </CustomModal>
  </div>
</template>

<script>
import { PlusOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import CustomModal from "@/components/modal/index.vue";
import { resolveTsConfigSelection } from "@/views/workbench/utils/tsConfigImport";

export default {
  components: {
    CustomModal,
    PlusOutlined,
  },
  props: {
    options: {
      type: Array,
      default: () => [],
    },
    languageCodes: {
      type: Array,
      default: () => [],
    },
    modelValue: {
      type: Array,
      default: () => [],
    },
    disabled: {
      type: Boolean,
      default: false,
    },
  },
  emits: ["update:modelValue"],
  data() {
    return {
      visible: false,
      isReading: false,
      fileList: [],
      selectionResult: null,
      missingColumns: [
        { title: "未匹配的模块前缀", dataIndex: "name", key: "name" },
      ],
    };
  },
  methods: {
    /**
     * 打开配置读取弹窗并清除上次预览。
     * @returns {void} 弹窗打开后结束。
     */
    openModal() {
      if (this.disabled) return;

      this.fileList = [];
      this.selectionResult = null;
      this.visible = true;
    },
    /**
     * 阻止配置文件上传到服务端。
     * @param {void} none 不接收参数。
     * @returns {boolean} 返回 false 以保留本地读取行为。
     */
    beforeUpload() {
      return false;
    },
    /**
     * 读取上传控件中的 JSON 并生成 TS 文件匹配预览。
     * @param {Object} info Ant Design Vue 上传变化信息。
     * @returns {Promise<void>} 预览更新或错误提示完成后结束。
     */
    async handleFileChange(info) {
      const uploadFile = info.file?.originFileObj || info.file;
      if (!uploadFile) return;

      this.fileList = [...(info.fileList || [])];
      this.selectionResult = null;
      if (!uploadFile.name?.toLowerCase().endsWith(".json")) {
        message.error("请选择 JSON 格式的文件");
        this.fileList = [];
        return;
      }

      this.isReading = true;
      try {
        this.selectionResult = await this.readConfigFile(uploadFile);
      } catch (error) {
        message.error(error.message || "配置读取失败");
        this.fileList = [];
      } finally {
        this.isReading = false;
      }
    },
    /**
     * 读取并解析本地 JSON，再调用纯匹配逻辑生成预览数据。
     * @param {File} file 用户选择的本地 JSON 文件。
     * @returns {Promise<Object>} 匹配文件与缺失模块结果。
     */
    async readConfigFile(file) {
      let content;
      try {
        content = await file.text();
      } catch (_error) {
        throw new Error("配置文件读取失败");
      }

      let configData;
      try {
        configData = JSON.parse(content);
      } catch (_error) {
        throw new Error("JSON 配置格式错误");
      }

      return resolveTsConfigSelection(
        configData,
        this.options,
        this.languageCodes,
      );
    },
    /**
     * 移除文件并清除当前匹配预览。
     * @returns {boolean} 返回 true 允许上传控件移除文件。
     */
    handleRemove() {
      this.fileList = [];
      this.selectionResult = null;
      return true;
    },
    /**
     * 确认预览并更新工作台 TS 文件选择。
     * @returns {void} 选择更新及提示完成后结束。
     */
    confirmSelection() {
      if (!this.selectionResult || this.isReading) return;

      const { matchedFiles, missingNames } = this.selectionResult;
      this.$emit("update:modelValue", [...matchedFiles]);
      this.closeModal();

      if (missingNames.length) {
        message.warning(
          "以下模块未被选到导入文件中：" + missingNames.join("、"),
        );
      } else {
        message.success(`已选择 ${matchedFiles.length} 个 TS 文件`);
      }
    },
    /**
     * 关闭弹窗并丢弃尚未确认的配置结果。
     * @returns {void} 暂存数据清除后结束。
     */
    closeModal() {
      this.visible = false;
      this.fileList = [];
      this.selectionResult = null;
    },
  },
};
</script>

<style scoped>
.ts-config-import {
  flex: 0 0 auto;
}

.ts-config-import__content {
  padding: 4px 0;
}

.ts-config-import__preview {
  margin-top: 12px;
}

.ts-config-import__summary {
  margin-bottom: 8px;
  color: rgba(0, 0, 0, 0.65);
}
</style>
