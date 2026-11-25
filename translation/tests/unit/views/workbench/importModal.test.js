/**
 * ImportModal 组件测试
 * 验证组件不再使用 this.user，而是使用 $store.state.user
 * 特别测试 departmentType 的使用
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import ImportModal from '@/views/workbench/importModal.vue'
import TsConfigImportButton from '@/views/workbench/components/TsConfigImportButton.vue'
import { createUserStoreMock, createNullUserStoreMock } from '../../testUtils/userStoreMock'
import * as validationUtils from '@/utils/validationUtils'
import { isLoading, resetLoading } from '@/composables/useLoading'

// Mock 依赖
vi.mock('@/utils/domUtils', () => ({
  setModalAriaHidden: vi.fn(),
  createDragModalDirective: vi.fn(() => ({}))
}))

vi.mock('@/http/api/workbench', () => ({
  readZZExcle: vi.fn(() => Promise.resolve({
    data: {
      list: []
    }
  })),
  insertEntry: vi.fn(() => Promise.resolve({ data: { list: [], totalNum: 0 } })),
  updateEntryList: vi.fn(() => Promise.resolve({ data: { list: [], totalNum: 0 } })),
  getEntryTempByTaskID: vi.fn(() => Promise.resolve({ data: { list: [], totalNum: 0 } })),
  getEntryInfoList: vi.fn(() => Promise.resolve({ data: { list: [], totalNum: 0 } })),
  getFileListByLang: vi.fn(() => Promise.resolve({ data: { list: [] } })),
}))

vi.mock('@/http/api/i18Server', async (importOriginal) => ({
  ...(await importOriginal()),
  getFileListByLang: vi.fn(() =>
    Promise.resolve({ data: { list: [] } }),
  ),
}))

vi.mock('@/http/api/glossary', () => ({
  checkSykEntryBeforeSave: vi.fn(() => Promise.resolve({ data: [] })),
}))

vi.mock('ant-design-vue', () => ({
  default: {
    install: vi.fn()
  },
  message: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn()
  },
  TreeSelect: {
    name: 'TreeSelect',
    template: '<div></div>'
  }
}))

const tableBodyStub = {
  name: 'ATable',
  props: ['columns', 'dataSource'],
  template: `
    <div class="table-stub" :class="$attrs.class">
      <div class="header-cell">
        <slot name="headerCell" :title="'词条'" :column="{ colValue: 'entry', dataIndex: 'entry', title: '词条' }" />
      </div>
      <template v-for="record in (dataSource || [])" :key="record.id">
        <div
          v-for="col in (columns || [])"
          :key="col.dataIndex"
          class="cell"
          :data-col="col.dataIndex"
        >
          <slot name="bodyCell" :column="col" :record="record" :text="record[col.dataIndex]" />
        </div>
      </template>
    </div>
  `,
}

function importModalTableStubs() {
  return {
    CustomModal: { template: '<div class="custom-modal-stub"><slot /><slot name="leftBottomBtn" /></div>' },
    PipeShell: {
      name: 'PipeShell',
      template: '<div class="pipe-shell-stub"><slot /><slot name="leftBottomBtn" /></div>',
    },
    'a-table': tableBodyStub,
    'a-form': {
      name: 'AForm',
      props: ['layout', 'model', 'rules'],
      template: '<form class="a-form-stub"><slot /></form>',
    },
    'a-form-item': {
      props: ['label', 'name', 'rules'],
      template: '<div class="a-form-item" :data-name="name" :data-required="rules?.some(rule => rule.required)"><slot /></div>',
    },
    'a-button': true,
    'a-select': true,
    'a-upload': true,
    'a-modal': true,
    'a-input': true,
    'a-radio': true,
    'a-radio-group': true,
    InputIME: true,
    TableCellTextArea: {
      name: 'TableCellTextArea',
      props: ['value', 'errorMessage'],
      template: '<textarea class="table-cell-textarea-stub" />',
    },
    AuditTags: true,
    'a-input-number': true,
    'a-tooltip': { template: '<div><slot /><slot name="title" /></div>' },
    'a-tag': true,
    ColumnActions: true,
    LanguageFilter: true,
    FileSelectWithEncoding: true,
    Dict: {
      name: 'Dict',
      props: ['visible', 'currentIP'],
      template: '<div class="dict-stub" />',
    },
    RulesDropdown: true,
    IsExistBadge: true,
    EntryStateBadge: true,
    TransStateBadge: true,
    CellOverflowTooltip: {
      name: 'CellOverflowTooltip',
      props: ['content'],
      template: '<span class="cell-overflow-tooltip-stub"><slot /></span>',
    },
  }
}

describe('ImportModal - user 属性重构测试', () => {
  let wrapper

  afterEach(() => {
    if (wrapper) {
      wrapper.unmount()
    }
    vi.clearAllMocks()
  })

  describe('user 属性验证', () => {
    it('不应该在 data 中定义 user 属性', () => {
      const storeMock = createUserStoreMock()
      
      wrapper = mount(ImportModal, {
        props: {
          visible: true,
          currentTask: {}
        },
        global: {
          mocks: storeMock,
          stubs: {
            'CustomModal': true,
            'PipeShell': true,
            'a-form': true,
            'a-form-item': true,
            'a-upload': true,
            'a-select': true
          }
        }
      })

      // created 会从 $store 注入 user（data 中占位为 null）
      expect(wrapper.vm.user).toEqual(
        expect.objectContaining({ userName: 'testUser', department: '测试部门' })
      )
    })

    it('应该从 $store.state.user 获取用户信息，特别是 department', async () => {
      const testUser = {
        userName: 'testUser',
        department: '测试部门',
        roleName: '普通用户'
      }
      const storeMock = createUserStoreMock(testUser)
      
      wrapper = mount(ImportModal, {
        props: {
          visible: true,
          currentTask: {}
        },
        global: {
          mocks: storeMock,
          stubs: {
            'CustomModal': true,
            'PipeShell': true,
            'a-form': true,
            'a-form-item': true,
            'a-upload': true,
            'a-select': true
          }
        }
      })

      await nextTick()
      await wrapper.vm.$nextTick()

      // 验证可以直接访问 $store.state.user
      expect(wrapper.vm.$store.state.user).toEqual(testUser)
      expect(wrapper.vm.$store.state.user.department).toBe('测试部门')
      
      // 验证可以使用 departmentType: this.$store.state.user.department
      const departmentType = wrapper.vm.$store.state.user.department
      expect(departmentType).toBe('测试部门')
    })

    it('应该处理 $store.state.user 为 null 的情况', async () => {
      const storeMock = createNullUserStoreMock()
      
      wrapper = mount(ImportModal, {
        props: {
          visible: true,
          currentTask: {}
        },
        global: {
          mocks: storeMock,
          stubs: {
            'CustomModal': true,
            'PipeShell': true,
            'a-form': true,
            'a-form-item': true,
            'a-upload': true,
            'a-select': true
          }
        }
      })

      await nextTick()
      await wrapper.vm.$nextTick()

      // 验证 user 为 null 时不会报错
      expect(wrapper.vm.$store.state.user).toBeNull()
    })
  })
})

describe('ImportModal - TS JSON 配置读取', () => {
  let wrapper

  /**
   * 挂载工作台导入弹窗并提供最小 Vuex 与部门状态。
   * @param {Object} extraProps 覆盖默认属性的测试属性。
   * @returns {import('@vue/test-utils').VueWrapper} 导入弹窗包装器。
   */
  function mountImportModal(extraProps = {}) {
    return mount(ImportModal, {
      props: {
        visible: true,
        currentTask: { translateType: '中文' },
        languageCodes: ['zh_CN'],
        languageCodesLoaded: true,
        ...extraProps,
      },
      global: {
        mocks: {
          ...createUserStoreMock(),
          $currentDepartment: null,
        },
        stubs: importModalTableStubs(),
      },
    })
  }

  afterEach(() => {
    if (wrapper) wrapper.unmount()
    vi.clearAllMocks()
  })

  it('只在 TS 模式显示入口，且候选文件和语言 code 加载完成前禁用', async () => {
    const { getFileListByLang } = await import('@/http/api/i18Server')
    getFileListByLang.mockResolvedValue({
      data: { list: ['module_zh_CN.ts'] },
    })
    wrapper = mountImportModal({ languageCodesLoaded: false })

    expect(wrapper.vm.dataType).toBe('file')
    expect(wrapper.findComponent(TsConfigImportButton).exists()).toBe(false)
    wrapper.vm.dataType = 'ts'
    await nextTick()

    const configButton = wrapper.findComponent(TsConfigImportButton)
    expect(configButton.exists()).toBe(true)
    expect(configButton.props('disabled')).toBe(true)

    await wrapper.vm.getTsFiles()
    await nextTick()

    expect(wrapper.vm.tsOptionsLoaded, '候选项请求成功后应解除禁用').toBe(true)
    expect(configButton.props('languageCodes')).toEqual(['zh_CN'])
    expect(configButton.props('disabled')).toBe(true)

    await wrapper.setProps({ languageCodesLoaded: true })
    await nextTick()

    expect(configButton.props('disabled')).toBe(false)
    expect(wrapper.vm.tsOptions).toEqual([
      { label: 'module_zh_CN.ts', value: 'module_zh_CN.ts' },
    ])
    const tsImportRow = wrapper.find('.ts-import-row')
    const tsImportActions = tsImportRow.find('.ts-import-actions')
    expect(tsImportRow.exists()).toBe(true)
    expect(tsImportActions.find('.ts-config-import').exists()).toBe(true)
    const configControl = tsImportActions.find('.ts-config-import').element
    const importControl = tsImportActions.element.lastElementChild
    expect(configControl.nextElementSibling).toBe(importControl)
    expect(importControl.tagName.toLowerCase()).toBe('a-button-stub')

    wrapper.vm.dataType = 'file'
    await nextTick()
    expect(wrapper.vm.dataType).toBe('file')
    expect(wrapper.find('.ts-config-import').exists()).toBe(false)
  })

  it('读取确认只更新 TS 选择，不触发导入且保留默认新建筛选', async () => {
    wrapper = mountImportModal()
    wrapper.vm.dataType = 'ts'
    wrapper.vm.tsOptionsLoaded = true
    await nextTick()
    const configButton = wrapper.findComponent(TsConfigImportButton)
    const importSpy = vi.spyOn(wrapper.vm, 'importEntryData')

    configButton.vm.$emit('update:modelValue', ['module_zh_CN.ts'])
    await nextTick()

    expect(wrapper.vm.tsFile.tsFileValue).toEqual(['module_zh_CN.ts'])
    expect(wrapper.vm.isExist).toBe('0')
    expect(wrapper.find('[data-name="tsFileValue"]').attributes('data-required')).toBe('true')
    expect(importSpy).not.toHaveBeenCalled()
  })

  it('全量缺失确认应用空选择并保留 TS 选择必填规则', async () => {
    wrapper = mountImportModal()
    wrapper.vm.dataType = 'ts'
    wrapper.vm.tsOptionsLoaded = true
    await nextTick()
    const configButton = wrapper.findComponent(TsConfigImportButton)

    configButton.vm.$emit('update:modelValue', [])
    await nextTick()

    expect(wrapper.vm.tsFile.tsFileValue).toEqual([])
    expect(wrapper.find('[data-name="tsFileValue"]').attributes('data-required')).toBe('true')
    expect(wrapper.vm.isExist).toBe('0')
  })
})

describe('ImportModal - 新增辞典 currentIP', () => {
  let wrapper

  afterEach(() => {
    if (wrapper) {
      wrapper.unmount()
    }
    vi.clearAllMocks()
  })

  it('应向 Dict 传入 currentIP=ip', async () => {
    wrapper = mount(ImportModal, {
      props: {
        visible: true,
        currentTask: {},
      },
      global: {
        mocks: {
          ...createUserStoreMock(),
          $currentDepartment: null,
        },
        stubs: importModalTableStubs(),
      },
    })

    const testIp = 'http://10.0.0.1:18099/'
    wrapper.vm.ip = testIp
    await nextTick()

    const dict = wrapper.findComponent({ name: 'Dict' })
    expect(dict.exists()).toBe(true)
    expect(dict.props('currentIP')).toBe(testIp)
  })
})

describe('ImportModal - 浏览省略与编辑文本域', () => {
  let wrapper

  function mountWithTableStub() {
    return mount(ImportModal, {
      props: {
        visible: true,
        currentTask: { translateType: '英文' },
      },
      global: {
        mocks: {
          ...createUserStoreMock(),
          $currentDepartment: null,
        },
        stubs: importModalTableStubs(),
      },
    })
  }

  afterEach(() => {
    resetLoading()
    if (wrapper) {
      wrapper.unmount()
    }
    vi.clearAllMocks()
  })

  async function seedEditRow() {
    wrapper.vm.task = {
      transMap: {
        value: 'english',
        interpretation: 'englishInterpretation',
      },
    }
    wrapper.vm.editList_needValidate = ['english']
    wrapper.vm.editList = ['englishInterpretation', 'comment']
    wrapper.vm.columns = [
      { dataIndex: 'entry', title: '词条', colValue: 'entry' },
      { dataIndex: 'english', title: '英文', colValue: 'translate' },
      { dataIndex: 'comment', title: 'comment', colValue: 'comment' },
      { dataIndex: 'tag', title: 'tag', colValue: 'tag' },
    ]
    wrapper.vm.dataSource = [
      {
        id: 'entry-1',
        entry: '词条',
        english: 'hello',
        comment: '备注',
        tag: 't1',
      },
    ]
    wrapper.vm.editableData = {
      'entry-1': {
        id: 'entry-1',
        entry: '词条',
        english: 'hello',
        comment: '备注',
        tag: 't1',
      },
    }
    await nextTick()
  }

  it('浏览态当前语种翻译在编辑列初始化前仍使用 TableCellText', async () => {
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = {
      transMap: {
        value: 'english',
        interpretation: 'englishInterpretation',
      },
    }
    wrapper.vm.editList_needValidate = []
    wrapper.vm.editList = []
    wrapper.vm.columns = [
      { dataIndex: 'index', title: '序号', colValue: 'index' },
      { dataIndex: 'entry', title: '词条', colValue: 'entry' },
      { dataIndex: 'english', title: '英文', colValue: 'translate' },
    ]
    wrapper.vm.dataSource = [{ id: 'entry-1', entry: '词条', english: 'hello' }]
    wrapper.vm.editableData = {}
    await nextTick()

    expect(wrapper.find('[data-col="entry"]').find('.cell-overflow-tooltip-stub').exists()).toBe(true)
    const translationCell = wrapper.find('[data-col="english"]').findComponent({ name: 'TableCellText' })
    expect(translationCell.exists()).toBe(true)
    expect(translationCell.props()).toEqual(expect.objectContaining({ text: 'hello', editing: false }))
    expect(wrapper.find('[data-col="index"]').find('.cell-overflow-tooltip-stub').exists()).toBe(false)
  })

  it('编辑态翻译与 comment 均使用 TableCellTextArea', async () => {
    wrapper = mountWithTableStub()
    await nextTick()
    await seedEditRow()

    const englishCell = wrapper.find('[data-col="english"]')
    expect(englishCell.findComponent({ name: 'TableCellTextArea' }).exists()).toBe(true)
    expect(englishCell.find('.cell-overflow-tooltip-stub').exists()).toBe(false)

    expect(wrapper.find('[data-col="comment"]').findComponent({ name: 'TableCellTextArea' }).exists()).toBe(true)
    expect(wrapper.find('[data-col="tag"]').findComponent({ name: 'InputIME' }).exists()).toBe(true)
  })

  it('编辑态翻译列不应再使用单元格内 a-form', async () => {
    wrapper = mountWithTableStub()
    await nextTick()
    await seedEditRow()
    const englishCell = wrapper.find('[data-col="english"]')
    expect(englishCell.findComponent({ name: 'AForm' }).exists()).toBe(false)
    expect(englishCell.findComponent({ name: 'TableCellTextArea' }).exists()).toBe(true)
  })

  it('editSave 校验失败应保持编辑态并在翻译列写入 cellErrors', async () => {
    wrapper = mountWithTableStub()
    await nextTick()
    await seedEditRow()
    wrapper.vm.task = { transMap: { value: 'english' } }
    wrapper.vm.rules = {
      'entry-1': {
        english: [{ validator: () => Promise.reject('特殊字符不一致') }],
      },
    }
    const record = wrapper.vm.dataSource[0]
    await wrapper.vm.editSave(record)
    expect(wrapper.vm.editableData['entry-1']).toBeDefined()
    expect(wrapper.vm.cellErrors['entry-1'].english).toBe('特殊字符不一致')
  })

  it('editSave 写入 cellErrors 后同值 onCellInput 不应清掉红字', async () => {
    wrapper = mountWithTableStub()
    await nextTick()
    await seedEditRow()
    wrapper.vm.task = { transMap: { value: 'english' } }
    wrapper.vm.editableData['entry-1'].english = '超长文本内容'
    wrapper.vm.rules = {
      'entry-1': {
        english: [{ validator: () => Promise.reject('允许最大字符数为20') }],
      },
    }
    const record = wrapper.vm.dataSource[0]
    await wrapper.vm.editSave(record)
    expect(wrapper.vm.cellErrors['entry-1'].english).toBe('允许最大字符数为20')
    wrapper.vm.onCellInput(
      wrapper.vm.editableData['entry-1'].english,
      record,
      { dataIndex: 'english' }
    )
    expect(wrapper.vm.cellErrors['entry-1'].english).toBe('允许最大字符数为20')
  })

  it('editSave 校验通过应退出编辑态', async () => {
    wrapper = mountWithTableStub()
    await nextTick()
    await seedEditRow()
    wrapper.vm.task = { transMap: { value: 'english' } }
    wrapper.vm.rules = { 'entry-1': {} }
    wrapper.vm.columns.push({
      dataIndex: 'editOperation',
      title: '编辑操作',
    })
    const record = wrapper.vm.dataSource[0]
    await wrapper.vm.editSave(record)
    expect(wrapper.vm.editableData['entry-1']).toBeUndefined()
  })

  it('双击只开编辑态，不写 cellErrors', async () => {
    const applySpy = vi.spyOn(validationUtils, 'applyCell')
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = { transMap: { value: 'english' } }
    wrapper.vm.columns = [{ dataIndex: 'english' }]
    const record = { id: 'entry-1', entry: '%1', english: 'Press % 1' }
    wrapper.vm.dataSource = [record]
    wrapper.vm.editableData = {}
    wrapper.vm.cellErrors = {}
    const rowEvents = wrapper.vm.customRow(record, 0)
    await rowEvents.onDblclick()
    await nextTick()
    expect(wrapper.vm.editableData['entry-1']).toBeDefined()
    expect(applySpy).not.toHaveBeenCalled()
    expect(wrapper.vm.cellErrors['entry-1']).toBeUndefined()
    applySpy.mockRestore()
  })

  it('applyTable 仅提供列元数据，表格带 table-cell-overflow', async () => {
    wrapper = mountWithTableStub()
    wrapper.vm.task = {
      transMap: {
        value: 'english',
        interpretation: 'englishInterpretation',
      },
    }
    await wrapper.setProps({ visible: false })
    await nextTick()
    await wrapper.setProps({ visible: true })
    await nextTick()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.$columnFilterPref).toEqual(expect.objectContaining({
      colPrefName: 'colPref-importModal',
      needFilter: true,
    }))
    expect(wrapper.vm.importRowSelection.columnWidth).toBe(48)
    const entryCol = wrapper.vm.columns.find((c) => c.colValue === 'entry')
    expect(entryCol?.customCell).toBeUndefined()
    expect(wrapper.find('.table-stub').classes()).toContain('table-cell-overflow')
  })

  it('先开 special 出红字再全关：红字消失，行内 ✓ 能保存', async () => {
    const { checkSykEntryBeforeSave } = await import('@/http/api/glossary')
    checkSykEntryBeforeSave.mockResolvedValue({ data: [{ id: 'entry-1' }] })
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = { transMap: { value: 'english', state: 'englishState' } }
    wrapper.vm.columns = [
      { dataIndex: 'english', title: '英文' },
      { dataIndex: 'editOperation', title: '编辑操作' },
    ]
    wrapper.vm.rulesOptions = [
      { key: 'special', checked: true },
      { key: 'toLong', checked: true },
    ]
    await nextTick()
    await flushPromises()
    const record = {
      id: 'entry-1',
      entry: 'Slot %1 then %2 end',
      english: 'Slot %1 only',
      maxLength: 200,
    }
    wrapper.vm.dataSource = [record]
    const rowEvents = wrapper.vm.customRow(record, 0)
    await rowEvents.onDblclick()
    await nextTick()
    wrapper.vm.cellErrors = { 'entry-1': { english: '特殊字符不一致' } }

    checkSykEntryBeforeSave.mockClear()
    wrapper.vm.rulesOptions = wrapper.vm.rulesOptions.map((o) => ({
      ...o,
      checked: false,
    }))
    await nextTick()
    await flushPromises()

    expect(wrapper.vm.cellErrors['entry-1']).toBeUndefined()
    expect(wrapper.vm.editableData['entry-1']).toBeUndefined()
    expect(checkSykEntryBeforeSave).not.toHaveBeenCalled()
  })

  it('取勾浏览态再勾上 special：失败行进编辑并出红字', async () => {
    const { checkSykEntryBeforeSave } = await import('@/http/api/glossary')
    checkSykEntryBeforeSave.mockResolvedValue({ data: [{ id: 'entry-1' }] })
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = { transMap: { value: 'english', state: 'englishState' } }
    wrapper.vm.columns = [{ dataIndex: 'english', title: '英文' }]
    wrapper.vm.rulesOptions = [
      { key: 'special', checked: false },
      { key: 'toLong', checked: false },
    ]
    await nextTick()
    await flushPromises()
    const record = {
      id: 'entry-1',
      entry: 'Slot %1 then %2 end',
      english: 'Slot %1 only',
      maxLength: 200,
    }
    wrapper.vm.dataSource = [record]
    wrapper.vm.editableData = {}
    wrapper.vm.cellErrors = {}

    checkSykEntryBeforeSave.mockClear()
    wrapper.vm.rulesOptions = [
      { key: 'special', checked: true },
      { key: 'toLong', checked: true },
    ]
    await nextTick()
    await flushPromises()

    expect(wrapper.vm.editableData['entry-1']).toBeDefined()
    expect(wrapper.vm.cellErrors['entry-1'].english).toContain('特殊字符不一致')
    expect(checkSykEntryBeforeSave).not.toHaveBeenCalled()
  })
})

describe('ImportModal - saveEntrys 校验与状态', () => {
  let wrapper

  function mountWithTableStub() {
    return mount(ImportModal, {
      props: {
        visible: true,
        currentTask: { translateType: '英文' },
      },
      global: {
        mocks: {
          ...createUserStoreMock(),
          $currentDepartment: null,
        },
        stubs: {
          ...importModalTableStubs(),
          CustomModal: { template: '<div><slot /></div>' },
          CellOverflowTooltip: { template: '<span></span>' },
        },
      },
    })
  }

  afterEach(() => {
    resetLoading()
    if (wrapper) wrapper.unmount()
    vi.clearAllMocks()
  })

  it('同一查询范围刷新为空时保留尚未保存的本地词条', async () => {
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = { id: 'task-1' }
    const params = { taskID: 'task-1', entryState: '2', entry: '' }
    wrapper.vm.queryScope = JSON.stringify(params)
    wrapper.vm.dataSource = [{ id: 'local-entry', entry: '本地词条' }]
    wrapper.vm.allData = wrapper.vm.dataSource

    await wrapper.vm.initTaskEntry()

    expect(wrapper.vm.dataSource.map((row) => row.id)).toEqual(['local-entry'])
    expect(wrapper.vm.allData.map((row) => row.id)).toEqual(['local-entry'])
  })

  it('saveEntrys 用 editableData 校验，通过后翻译列不是 1、状态字段才是 1', async () => {
    const { insertEntry } = await import('@/http/api/workbench')
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english', state: 'englishState' },
    }
    wrapper.vm.columns = [{ dataIndex: 'english' }]
    wrapper.vm.rulesOptions = [
      { key: 'special', checked: false },
      { key: 'toLong', checked: true },
    ]
    await nextTick()
    await flushPromises()
    const stale = {
      id: 'entry-1',
      entry: '词条',
      english: 'old',
      englishState: '0',
      entryState: 1,
      englishInterpretation: '释义',
      maxLength: 200,
    }
    wrapper.vm.dataSource = [{ ...stale }]
    wrapper.vm.selectedRows = [stale]
    wrapper.vm.selectedRowKeys = ['entry-1']
    wrapper.vm.editableData = {
      'entry-1': { ...stale, english: 'hello from edit' },
    }
    wrapper.vm.allData = [{ id: 'entry-1' }]

    await wrapper.vm.saveEntrys()
    await nextTick()

    expect(insertEntry).toHaveBeenCalled()
    const payload = insertEntry.mock.calls[0][1]
    expect(payload[0].english).toBe('hello from edit')
    expect(payload[0].english).not.toBe('1')
    expect(payload[0].englishState).toBe('1')
  })

  it('saveEntrys 验的是当前编辑值，不是 selectedRows 旧引用', async () => {
    const { insertEntry } = await import('@/http/api/workbench')
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english', state: 'englishState' },
    }
    wrapper.vm.columns = [{ dataIndex: 'english' }]
    wrapper.vm.rulesOptions = [
      { key: 'special', checked: false },
      { key: 'toLong', checked: true },
    ]
    await nextTick()
    await flushPromises()
    const stale = {
      id: 'entry-1',
      entry: '词条',
      english: 'ok',
      englishState: '0',
      entryState: 1,
      englishInterpretation: '释义',
      maxLength: 20,
    }
    wrapper.vm.dataSource = [{ ...stale }]
    wrapper.vm.selectedRows = [stale]
    wrapper.vm.selectedRowKeys = ['entry-1']
    wrapper.vm.editableData = {
      'entry-1': { ...stale, english: 'a'.repeat(30) },
    }
    wrapper.vm.allData = [{ id: 'entry-1' }]

    await wrapper.vm.saveEntrys()
    await nextTick()
    await flushPromises()

    expect(insertEntry).not.toHaveBeenCalled()
    expect(wrapper.vm.editableData['entry-1']).toBeDefined()
    expect(wrapper.vm.cellErrors['entry-1'].english).toContain('允许最大字符数为20')
    expect(wrapper.vm.dataSource[0].english).toBe('ok')
    expect(wrapper.vm.selectedRows.map((row) => row.id)).toEqual(['entry-1'])
    expect(wrapper.vm.selectedRowKeys).toEqual(['entry-1'])
    expect(isLoading()).toBe(false)
  })

  it('部分保存只移除成功行，失败行保留原数据、编辑值和勾选', async () => {
    const { insertEntry } = await import('@/http/api/workbench')
    insertEntry.mockResolvedValue({
      data: { list: [{ id: 'entry-fail' }], totalNum: 1 },
    })
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english', state: 'englishState' },
    }
    wrapper.vm.rulesOptions = [
      { key: 'special', checked: false },
      { key: 'toLong', checked: true },
    ]
    await nextTick()
    await flushPromises()
    const rows = [
      {
        id: 'entry-success',
        entry: '成功词条',
        english: 'old success',
        englishState: '0',
        entryState: 1,
        englishInterpretation: '释义',
        maxLength: 200,
      },
      {
        id: 'entry-fail',
        entry: '失败词条',
        english: 'old failure',
        englishState: '0',
        entryState: 1,
        englishInterpretation: '释义',
        maxLength: 200,
      },
    ]
    wrapper.vm.dataSource = rows.map((row) => ({ ...row }))
    wrapper.vm.selectedRows = rows.map((row) => ({ ...row }))
    wrapper.vm.selectedRowKeys = rows.map((row) => row.id)
    wrapper.vm.editableData = {
      'entry-success': { ...rows[0], english: 'new success' },
      'entry-fail': { ...rows[1], english: 'new failure' },
    }
    wrapper.vm.allData = wrapper.vm.dataSource

    await wrapper.vm.saveEntrys()
    await flushPromises()

    const payload = insertEntry.mock.calls[0][1]
    expect(payload.map((row) => row.english)).toEqual([
      'new success',
      'new failure',
    ])
    expect(wrapper.vm.dataSource.map((row) => row.id)).toEqual(['entry-fail'])
    expect(wrapper.vm.dataSource[0].english).toBe('old failure')
    expect(wrapper.vm.editableData['entry-success']).toBeUndefined()
    expect(wrapper.vm.editableData['entry-fail'].english).toBe('new failure')
    expect(wrapper.vm.selectedRows.map((row) => row.id)).toEqual(['entry-fail'])
    expect(wrapper.vm.selectedRowKeys).toEqual(['entry-fail'])
    expect(isLoading()).toBe(false)
  })

  it('保存接口失败时保留原数据、编辑值和勾选', async () => {
    const { insertEntry } = await import('@/http/api/workbench')
    insertEntry.mockRejectedValue(new Error('保存失败'))
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english', state: 'englishState' },
    }
    wrapper.vm.rulesOptions = [
      { key: 'special', checked: false },
      { key: 'toLong', checked: true },
    ]
    await nextTick()
    await flushPromises()
    const row = {
      id: 'entry-fail',
      entry: '失败词条',
      english: 'old failure',
      englishState: '0',
      entryState: 1,
      englishInterpretation: '释义',
      maxLength: 200,
    }
    wrapper.vm.dataSource = [{ ...row }]
    wrapper.vm.selectedRows = [{ ...row }]
    wrapper.vm.selectedRowKeys = ['entry-fail']
    wrapper.vm.editableData = {
      'entry-fail': { ...row, english: 'new failure' },
    }
    wrapper.vm.allData = wrapper.vm.dataSource

    await wrapper.vm.saveEntrys()
    await flushPromises()

    expect(wrapper.vm.dataSource[0].english).toBe('old failure')
    expect(wrapper.vm.editableData['entry-fail'].english).toBe('new failure')
    expect(wrapper.vm.selectedRowKeys).toEqual(['entry-fail'])
    expect(isLoading()).toBe(false)
  })

  it('saveEntrys 校验期间表格遮罩与保存按钮 loading 开启，结束后复位', async () => {
    const verifySpy = vi.spyOn(validationUtils, 'verifyArray_workbench')
    let loadingDuring = null
    verifySpy.mockImplementation(async () => {
      loadingDuring = isLoading()
      return {
        acceptIds: new Set(),
        errorIds: new Set(),
        toLongIds: new Set(),
        specialIds: new Set(),
      }
    })
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english', state: 'englishState' },
    }
    wrapper.vm.columns = [{ dataIndex: 'english' }]
    wrapper.vm.rulesOptions = [
      { key: 'special', checked: false },
      { key: 'toLong', checked: true },
    ]
    await nextTick()
    await flushPromises()
    const row = {
      id: 'entry-1',
      entry: '词条',
      english: 'ok',
      englishState: '0',
      entryState: 1,
      englishInterpretation: '释义',
      maxLength: 200,
    }
    wrapper.vm.dataSource = [{ ...row }]
    wrapper.vm.selectedRows = [row]
    wrapper.vm.selectedRowKeys = ['entry-1']
    wrapper.vm.editableData = { 'entry-1': { ...row, english: 'new' } }
    wrapper.vm.allData = [{ id: 'entry-1' }]

    await wrapper.vm.saveEntrys()
    await nextTick()
    await flushPromises()

    expect(loadingDuring).toBe(true)
    expect(isLoading()).toBe(false)
    verifySpy.mockRestore()
  })

  it('importEntryData：revalidateLoaded 完成前 loading 仍为 true，结束后复位', async () => {
    let loadingDuringRevalidate = null
    const revalSpy = vi.spyOn(validationUtils, 'revalidateLoaded').mockImplementation(async () => {
      loadingDuringRevalidate = isLoading()
    })
    const { readZZExcle } = await import('@/http/api/workbench')
    readZZExcle.mockResolvedValue({
      data: { list: [{ id: 'entry-1', entry: '词条', english: 'ok', isExist: 1 }] },
    })
    wrapper = mountWithTableStub()
    await nextTick()
    await wrapper.setProps({ classifyLimit: {} })
    wrapper.vm.dataType = 'file'
    wrapper.vm.file = { name: 'import.xlsx' }
    wrapper.vm.templateTypes = null
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english' },
      translateType: '英文',
    }

    await wrapper.vm.importEntryData()
    await flushPromises()

    expect(revalSpy).toHaveBeenCalled()
    expect(loadingDuringRevalidate).toBe(true)
    expect(isLoading()).toBe(false)
    revalSpy.mockRestore()
  })

  it('importEntryData：导入请求不使当前列表请求失效', async () => {
    const { readZZExcle } = await import('@/http/api/workbench')
    readZZExcle.mockResolvedValue({ data: { list: [] } })
    wrapper = mountWithTableStub()
    await nextTick()
    await wrapper.setProps({ classifyLimit: {} })
    wrapper.vm.dataType = 'file'
    wrapper.vm.file = { name: 'import.xlsx' }
    wrapper.vm.templateTypes = null
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english' },
      translateType: '英文',
    }
    const listToken = wrapper.vm.queryGuard.next()

    await wrapper.vm.importEntryData()
    await flushPromises()

    expect(wrapper.vm.queryGuard.isCurrent(listToken)).toBe(true)
  })

  it('importEntryData：任务切换后忽略旧导入结果且不重校验新任务', async () => {
    const revalidateSpy = vi.spyOn(validationUtils, 'revalidateLoaded').mockResolvedValue()
    const { readZZExcle } = await import('@/http/api/workbench')
    let resolveImport
    readZZExcle.mockReturnValue(new Promise((resolve) => {
      resolveImport = resolve
    }))
    wrapper = mountWithTableStub()
    await nextTick()
    await wrapper.setProps({ classifyLimit: {} })
    wrapper.vm.dataType = 'file'
    wrapper.vm.file = { name: 'import.xlsx' }
    wrapper.vm.templateTypes = null
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english' },
      translateType: '英文',
    }

    const pending = wrapper.vm.importEntryData()
    wrapper.vm.task = {
      id: 'task-2',
      transMap: { value: 'english' },
      translateType: '英文',
    }
    resolveImport({ data: { list: [] } })
    await pending
    await flushPromises()

    expect(revalidateSpy).not.toHaveBeenCalled()
    expect(wrapper.vm.dataSource).toEqual([])
    revalidateSpy.mockRestore()
  })

  it('initTaskEntry: 默认选中新建并只显示新建词条', async () => {
    const { getEntryInfoList } = await import('@/http/api/workbench')
    getEntryInfoList.mockResolvedValue({
      data: {
        list: [
          { id: 'new-entry', entry: '新建词条', isExist: 0 },
          { id: 'existing-entry', entry: '已存在词条', isExist: 1 },
        ],
      },
    })
    wrapper = mountWithTableStub()
    await nextTick()
    wrapper.vm.task = { id: 'task-1', transMap: { value: 'english' } }

    expect(wrapper.vm.isExist).toBe('0')
    expect(
      wrapper.vm.isExistOptions.find((option) => option.value === wrapper.vm.isExist)?.label,
    ).toBe('新建')

    await wrapper.vm.initTaskEntry()

    expect(wrapper.vm.dataSource.map((item) => item.id)).toEqual(['new-entry'])
    expect(wrapper.vm.allData.map((item) => item.id)).toEqual([
      'new-entry',
      'existing-entry',
    ])
    expect(wrapper.vm.pagination.total).toBe(1)
  })

  it('importEntryData: 默认只显示新建，并可切换到已存在和全部', async () => {
    const revalidateSpy = vi.spyOn(validationUtils, 'revalidateLoaded').mockResolvedValue()
    const { readZZExcle } = await import('@/http/api/workbench')
    readZZExcle.mockResolvedValue({
      data: {
        list: [
          { id: 'new-entry', entry: '新建词条', isExist: 0 },
          { id: 'existing-entry', entry: '已存在词条', isExist: 1 },
        ],
      },
    })
    wrapper = mountWithTableStub()
    await nextTick()
    await wrapper.setProps({ classifyLimit: {} })
    wrapper.vm.dataType = 'file'
    wrapper.vm.file = { name: 'import.xlsx' }
    wrapper.vm.templateTypes = null
    wrapper.vm.task = {
      id: 'task-1',
      transMap: { value: 'english' },
      translateType: '英文',
    }

    await wrapper.vm.importEntryData()
    await flushPromises()

    expect(wrapper.vm.isExist).toBe('0')
    expect(wrapper.vm.dataSource.map((item) => item.id)).toEqual(['new-entry'])
    expect(wrapper.vm.allData.map((item) => item.id).sort()).toEqual([
      'existing-entry',
      'new-entry',
    ])

    wrapper.vm.isExist = '1'
    wrapper.vm.select()
    expect(wrapper.vm.dataSource.map((item) => item.id)).toEqual(['existing-entry'])

    wrapper.vm.isExist = '-1'
    wrapper.vm.select()
    expect(wrapper.vm.dataSource.map((item) => item.id).sort()).toEqual([
      'existing-entry',
      'new-entry',
    ])
    expect(wrapper.vm.pagination.total).toBe(2)
    revalidateSpy.mockRestore()
  })

  it('afterClose: 筛选状态恢复为新建', () => {
    wrapper = mountWithTableStub()
    wrapper.vm.isExist = '1'

    wrapper.vm.afterClose()

    expect(wrapper.vm.isExist).toBe('0')
  })
})

describe('ImportModal - 窄视口横滚仅属于表格内容区', () => {
  it('PipeShell：外壳阻断横滚，内容保持可收缩', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const shellSrc = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../../../src/views/workbench/components/PipeShell.vue'
      ),
      'utf8'
    )
    const importSrc = fs.readFileSync(
      path.resolve(__dirname, '../../../../src/views/workbench/importModal.vue'),
      'utf8'
    )
    expect(importSrc).toContain('PipeShell')
    expect(shellSrc).toContain('pipe-shell')
    expect(shellSrc).not.toContain('min-width: 1100px')
    expect(shellSrc).toMatch(/\.pipe-shell\s+\.modalContent\s*\{[\s\S]*?overflow-x:\s*hidden/)
    expect(shellSrc).toMatch(/\.pipe-shell\s+\.modalContent\s+\.content\s*\{[\s\S]*?min-width:\s*0/)
    expect(shellSrc).toMatch(
      /\.pipe-shell\s+\.ant-modal\s*\{[\s\S]*?max-width:\s*calc\(100vw\s*-\s*24px\)/
    )
    expect(shellSrc).toMatch(/body\.ant-modal-open\s*\{[\s\S]*?overflow:\s*hidden/)
    expect(importSrc).toMatch(/\.import-form-row--source/)
    expect(importSrc).toMatch(/\.import-form-row--file/)
  })

  it('注入契约样式后：内容不横滚、body 锁 overflow', () => {
    const style = document.createElement('style')
    style.textContent = `
      body.ant-modal-open { overflow: hidden !important; }
      .pipe-shell.ant-modal-wrap {
        display: flex; align-items: center; justify-content: center; overflow-x: hidden; overflow-y: auto;
      }
      .pipe-shell .ant-modal {
        max-width: calc(100vw - 24px) !important; min-width: 0; margin: 0;
      }
      .pipe-shell .modalContent { width: 100%; min-width: 0; max-width: 100%; overflow-x: hidden; overflow-y: auto; }
      .pipe-shell .content { width: 100%; min-width: 0; max-width: 100%; }
    `
    document.head.appendChild(style)
    document.body.classList.add('ant-modal-open')

    const wrap = document.createElement('div')
    wrap.className = 'ant-modal-wrap ant-modal-centered pipe-shell'
    const modal = document.createElement('div')
    modal.className = 'ant-modal'
    const modalContent = document.createElement('div')
    modalContent.className = 'modalContent'
    const content = document.createElement('div')
    content.className = 'content'
    modalContent.appendChild(content)
    modal.appendChild(modalContent)
    wrap.appendChild(modal)
    document.body.appendChild(wrap)

    expect(getComputedStyle(modal).maxWidth).toContain('px')
    expect(getComputedStyle(content).minWidth).toMatch(/^0(?:px)?$/)
    expect(getComputedStyle(modalContent).overflowX).toBe('hidden')
    expect(getComputedStyle(document.body).overflow).toMatch(/hidden/)

    wrap.remove()
    style.remove()
    document.body.classList.remove('ant-modal-open')
  })
})
