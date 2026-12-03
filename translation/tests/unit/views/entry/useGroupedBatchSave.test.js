import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import request from '@/http/request'
import { applyCell, openSetEdit } from '@/utils/validationUtils.js'
import { usePreTranslateEdit } from '@/views/entry/composables/usePreTranslateEdit.js'

vi.mock('@/http/request', () => ({
  default: vi.fn(),
  requestMultipart: vi.fn(),
}))

const { execute, save } = usePreTranslateEdit()

/**
 * 构造带独立分类、产品相关字段和翻译关联 ID 的原词条。
 * @param {string} id 词条 ID。
 * @param {Object} [fields] 覆盖默认值。
 * @returns {Object} 原词条。
 */
function entry(id, fields = {}) {
  return {
    id,
    entry: '断路器',
    english: 'old',
    russian: `原俄文 ${id}`,
    maxLength: 100,
    classfy1: '',
    classfy2: `分类 ${id}`,
    tableName: `table-${id}`,
    versionID: `version-${id}`,
    enTransId: `translation-${id}`,
    tag: `tag-${id}`,
    ...fields,
  }
}

/**
 * 创建批量编辑保存需要的响应式工作表状态。
 * @param {Object[]} dataSource 顶层工作行。
 * @param {string[]} [methods] 当前启用的规则。
 * @returns {Object} 可编辑的工作表状态。
 */
function createVm(dataSource, methods = []) {
  return reactive({
    dataSource,
    editableData: {},
    cellErrors: {},
    rules: {},
    rulesOptions: methods.map((key) => ({ key, checked: true })),
    fieldsNeedSave: ['entry', 'english', 'russian'],
    preTranslateSnapshot: null,
    reviewActive: true,
  })
}

/**
 * 构造保存接口逐行结果，模拟真实 API 的全成功或部分成功响应。
 * @param {string[]} successIds 已确认成功的 ID。
 * @param {string[]} [failedIds] 被拒绝的 ID。
 * @returns {void} 下一次请求使用该响应。
 */
function mockSaveResult(successIds, failedIds = []) {
  request.mockResolvedValueOnce({
    code: failedIds.length ? 203 : 200,
    data: {
      list: [
        ...successIds.map((id) => ({ id, success: true, message: 'OK' })),
        ...failedIds.map((id) => ({ id, success: false, message: '落库失败' })),
      ],
      totalNum: successIds.length + failedIds.length,
    },
  })
}

beforeEach(() => request.mockReset())

describe('批量编辑去重保存', () => {
  it('代表行自身变化与子行收敛均以各原词条为底板并跳过等值成员', async () => {
    const representative = entry('representative', { groupCount: 3 })
    const child = entry('child', {
      entry: '子项原文', english: 'child old', russian: representative.russian, children: null,
    })
    const alreadyEqual = entry('equal', { english: 'common', russian: representative.russian })
    const removed = entry('removed')
    const vm = createVm([{ ...representative, english: 'common', groupCount: 3 }])
    const childWork = { ...child, children: undefined, russian: '行内已确认俄文', index: 2 }
    await openSetEdit(childWork, ['english', 'russian'], vm)
    vm.editableData.child.english = '成员曾独立编辑的英文'
    const childrenById = new Map([['representative', [childWork, { ...alreadyEqual }]]])
    mockSaveResult(['representative', 'child'])

    const result = await save(vm, {
      childrenById,
      originalRows: [representative, child, alreadyEqual, removed],
    })

    const { groupCount, ...expectedRepresentative } = representative
    const { children, ...expectedChild } = child
    const expectedRows = [
      { ...expectedRepresentative, english: 'common' },
      { ...expectedChild, english: 'common' },
    ]
    expect(request).toHaveBeenCalledExactlyOnceWith({
      url: '/entryInfo/updateEntryInfoList',
      method: 'POST',
      params: { notes: '批量编辑' },
      data: expectedRows,
    })
    expect(result.savedRecords).toEqual(expectedRows)
    expect(result.remaining).toEqual([])
    expect(result.remainingIds).toEqual([])
    expect(result.childrenById.size).toBe(0)
    expect(vm.dataSource).toEqual([])
    expect(vm.editableData).toEqual({})
    expect(child.english).toBe('child old')
  })

  it('代表行未改时仍收敛非空译文，只提交不一致成员并重试失败成员', async () => {
    const representative = entry('representative', { english: 'shared', russian: 'общий' })
    const divergent = entry('divergent', { english: 'old', russian: 'общий' })
    const failed = entry('failed', { english: 'older', russian: 'общий' })
    const equal = entry('equal', { english: 'shared', russian: 'общий' })
    const originalRows = [representative, divergent, failed, equal]
    const vm = createVm([{ ...representative }])
    mockSaveResult(['divergent'], ['failed'])

    const result = await save(vm, {
      childrenById: new Map([[representative.id, [divergent, failed, equal]]]),
      originalRows,
    })

    expect(request.mock.calls[0][0].data).toEqual([
      { ...divergent, english: 'shared' },
      { ...failed, english: 'shared' },
    ])
    expect(result.savedRecords).toEqual([{ ...divergent, english: 'shared' }])
    expect(result.remainingIds).toEqual(['failed'])
    expect(vm.dataSource.map(({ id }) => id)).toEqual(['failed'])

    mockSaveResult(['failed'])
    const retry = await save(vm, {
      childrenById: result.childrenById,
      retryTargetsById: result.retryTargetsById,
      originalRows,
    })

    expect(request.mock.calls[1][0].data).toEqual([{ ...failed, english: 'shared' }])
    expect(retry.remainingIds).toEqual([])
  })

  it.each(['', null, undefined, '   '])('代表译文为空白（%j）时保留子行译文', async (blankValue) => {
    const representative = entry('representative', { english: 'shared', russian: blankValue })
    const child = entry('child', { english: 'shared', russian: '子行已有俄文' })
    const vm = createVm([{ ...representative }])

    const result = await save(vm, {
      childrenById: new Map([[representative.id, [child]]]),
      originalRows: [representative, child],
    })

    expect(request).not.toHaveBeenCalled()
    expect(result.remainingIds).toEqual(['representative', 'child'])
    expect(child.russian).toBe('子行已有俄文')
  })

  it('代表行主动清空译文只清空代表行，子行保留自己的译文', async () => {
    const representative = entry('representative', { english: 'old', russian: 'old-ru' })
    const child = entry('child', { english: 'old', russian: 'child-ru' })
    const vm = createVm([{ ...representative, english: 'new', russian: '' }])
    mockSaveResult(['representative', 'child'])

    const result = await save(vm, {
      childrenById: new Map([[representative.id, [child]]]),
      originalRows: [representative, child],
    })

    expect(request.mock.calls[0][0].data).toEqual([
      { ...representative, english: 'new', russian: '' },
      { ...child, english: 'new' },
    ])
    expect(result.savedRecords[1].russian).toBe('child-ru')
  })

  it('代表行明确修改原文时才将原文目标传播给子行', async () => {
    const representative = entry('representative', {
      entry: '旧原文', english: '', russian: '',
    })
    const child = entry('child', {
      entry: '子行旧原文', english: '', russian: '',
    })
    const vm = createVm([{ ...representative, entry: '新原文' }])
    mockSaveResult(['representative', 'child'])

    const result = await save(vm, {
      childrenById: new Map([[representative.id, [child]]]),
      originalRows: [representative, child],
    })

    expect(request.mock.calls[0][0].data).toEqual([
      { ...representative, entry: '新原文' },
      { ...child, entry: '新原文' },
    ])
    expect(result.remainingIds).toEqual([])
  })

  it('仅子行有去重前的独立草稿时，不提交任何词条', async () => {
    const representative = entry('representative')
    const child = entry('child', {
      english: representative.english, russian: representative.russian,
    })
    const vm = createVm([{ ...representative }])
    const childWork = { ...child }
    await openSetEdit(childWork, ['russian'], vm)
    vm.editableData.child.russian = '独立新译文'
    const result = await save(vm, {
      childrenById: new Map([['representative', [childWork]]]),
      originalRows: [representative, child],
    })

    expect(request).not.toHaveBeenCalled()
    expect(result.savedRecords).toEqual([])
    expect(result.remainingIds).toEqual(['representative', 'child'])
  })

  it('代表行校验失败时保留整组草稿，仅保存其他通过校验的组', async () => {
    const representative = entry('representative', { english: 'ok', russian: '', maxLength: 2 })
    const child = entry('child', { russian: '' })
    const other = entry('other')
    const working = { ...representative }
    const vm = createVm([working, { ...other, english: 'updated' }], ['toLong'])
    await openSetEdit(working, ['english'], vm)
    vm.editableData.representative.english = 'too long'
    const childWork = { ...child }
    await openSetEdit(childWork, ['russian'], vm)
    vm.editableData.child.russian = '待同步完成时提交的独立草稿'
    const childrenById = new Map([['representative', [childWork]]])
    mockSaveResult(['other'])

    const result = await save(vm, { childrenById, originalRows: [representative, child, other] })

    expect(request.mock.calls[0][0].data.map(({ id }) => id)).toEqual(['other'])
    expect(result.allPassed).toBe(false)
    expect(result.validationFailedCount).toBe(1)
    expect(result.childrenById).toEqual(childrenById)
    expect(result.remainingIds).toEqual(['representative', 'child'])
    expect(vm.dataSource.map(({ id }) => id)).toEqual(['representative'])
    expect(vm.editableData.representative.english).toBe('too long')
    expect(vm.cellErrors.representative.english).toContain('允许最大字符数为2')
    expect(vm.editableData.child.russian).toBe('待同步完成时提交的独立草稿')
  })

  it('用成员自身的原文和长度校验变更，失败成员留在同组，重试跳过成功 ID', async () => {
    const representative = entry('representative', { entry: '断路器 %1', english: '', russian: '' })
    const short = entry('short', { entry: '断路器 %1', english: '', russian: '', maxLength: 4 })
    const placeholder = entry('placeholder', { entry: '断路器 %2', english: '', russian: '' })
    const rejected = entry('rejected', { entry: '断路器 %1', english: 'old %1', russian: '' })
    const originalRows = [representative, short, placeholder, rejected]
    const vm = createVm([{ ...representative, english: 'breaker %1' }], ['special', 'toLong'])
    const rejectedWork = { ...rejected, russian: 'русский %1' }
    mockSaveResult(['representative'], ['rejected'])

    const result = await save(vm, {
      childrenById: new Map([['representative', [{ ...short }, { ...placeholder }, rejectedWork]]]),
      originalRows,
    })

    expect(request.mock.calls[0][0].data.map(({ id }) => id)).toEqual(['representative', 'rejected'])
    expect(result.savedRecords.map(({ id }) => id)).toEqual(['representative'])
    expect(result.validationFailedCount).toBe(2)
    expect(result.failedCount).toBe(1)
    expect(result.childrenById.get('short').map(({ id }) => id)).toEqual(['placeholder', 'rejected'])
    expect(result.remaining).toEqual(vm.dataSource)
    expect(result.remainingIds).toEqual(['short', 'placeholder', 'rejected'])
    expect(vm.dataSource.map(({ id }) => id)).toEqual(['short'])
    expect(vm.editableData.short.english).toBe('breaker %1')
    expect(vm.cellErrors.short.english).toContain('允许最大字符数为4')
    expect(vm.cellErrors.placeholder.english).toContain('特殊字符不一致')
    expect(vm.editableData).not.toHaveProperty('rejected')

    vm.editableData.short.english = 'B %1'
    await applyCell(vm, 'short', 'english')
    expect(vm.cellErrors.short).toBeUndefined()
    mockSaveResult(['short', 'rejected'])

    const retry = await save(vm, {
      childrenById: result.childrenById,
      retryTargetsById: result.retryTargetsById,
      originalRows,
    })

    expect(request.mock.calls[1][0].data).toEqual([
      { ...short, english: 'B %1' },
      { ...rejected, english: 'B %1' },
    ])
    expect(retry.remainingIds).toEqual(['placeholder'])
    expect(vm.dataSource.map(({ id }) => id)).toEqual(['placeholder'])
    expect(vm.editableData.placeholder.english).toBe('B %1')

    vm.editableData.placeholder.english = 'breaker %2'
    mockSaveResult(['placeholder'])
    await save(vm, { childrenById: retry.childrenById, originalRows })

    expect(request.mock.lastCall[0].data).toEqual([{ ...placeholder, english: 'breaker %2' }])
    expect(vm.dataSource).toEqual([])
    expect(vm.editableData).toEqual({})
    expect(vm.cellErrors).toEqual({})
  })

  it('代表行空译文保留子行旧译文，避免触发无关字段校验', async () => {
    const representative = entry('representative', { russian: '', maxLength: 5 })
    const child = entry('child', { russian: 'already too long', maxLength: 5 })
    const vm = createVm([{ ...representative, english: 'new' }], ['toLong'])
    mockSaveResult(['representative', 'child'])

    const result = await save(vm, {
      childrenById: new Map([['representative', [child]]]),
      originalRows: [representative, child],
    })

    expect(result.savedRecords).toEqual([
      { ...representative, english: 'new' },
      { ...child, english: 'new' },
    ])
  })

  it('请求异常保留已尝试行的草稿，原样保留未尝试的组', async () => {
    const representative = entry('representative')
    const child = entry('child', { russian: representative.russian })
    const untouched = entry('untouched')
    const untouchedChild = entry('untouched-child', {
      english: untouched.english, russian: untouched.russian,
    })
    const vm = createVm([{ ...representative, english: 'new' }, { ...untouched }])
    const untouchedWork = { ...untouchedChild }
    const originalRows = [representative, child, untouched, untouchedChild]
    request.mockRejectedValueOnce(new Error('连接失败'))

    const result = await save(vm, {
      childrenById: new Map([['representative', [{ ...child }]], ['untouched', [untouchedWork]]]),
      originalRows,
    })

    expect(result.savedRecords).toEqual([])
    expect(result.failedCount).toBe(2)
    expect(result.childrenById).toEqual(new Map([
      ['representative', [child]], ['untouched', [untouchedWork]],
    ]))
    expect(result.remainingIds).toEqual(['representative', 'child', 'untouched', 'untouched-child'])
    expect(vm.dataSource.map(({ id }) => id)).toEqual(['representative', 'untouched'])
    expect(vm.editableData.representative.english).toBe('new')
    expect(vm.editableData.child).toBeUndefined()
    expect(vm.reviewActive).toBe(true)
  })

  it('响应遗漏的成员保持待重试，仅移除接口明确确认的原 ID', async () => {
    const representative = entry('representative')
    const child = entry('child')
    const vm = createVm([{ ...representative, english: 'new' }])
    mockSaveResult(['representative'])

    const result = await save(vm, {
      childrenById: new Map([['representative', [{ ...child }]]]),
      originalRows: [representative, child],
    })

    expect(request.mock.lastCall[0].data.map(({ id }) => id)).toEqual(['representative', 'child'])
    expect(result.savedRecords.map(({ id }) => id)).toEqual(['representative'])
    expect(result.failedCount).toBe(1)
    expect(result.remainingIds).toEqual(['child'])
    expect(vm.editableData.child.english).toBe('new')
    expect(vm.reviewActive).toBe(true)
  })

  it('多个失败成员仍是同一组；更换代表行也保留其他失败成员的待保存字段', async () => {
    const representative = entry('representative', { russian: '原俄文' })
    const child = entry('child', { english: 'shared', russian: '原俄文' })
    const secondChild = entry('second-child', { russian: '原俄文' })
    const originalRows = [representative, child, secondChild]
    const vm = createVm([{ ...representative, english: 'shared', russian: 'общий' }])
    mockSaveResult(['representative'], ['child', 'second-child'])

    const result = await save(vm, {
      childrenById: new Map([['representative', [child, secondChild]]]),
      originalRows,
    })

    expect(vm.dataSource.map(({ id }) => id)).toEqual(['child'])
    expect(result.childrenById.get('child').map(({ id }) => id)).toEqual(['second-child'])
    expect(result.remainingIds).toEqual(['child', 'second-child'])

    vm.editableData.child.russian = 'исправлено'
    mockSaveResult(['child', 'second-child'])
    await save(vm, {
      childrenById: result.childrenById,
      retryTargetsById: result.retryTargetsById,
      originalRows,
    })

    expect(request.mock.lastCall[0].data).toEqual([
      { ...child, russian: 'исправлено' },
      { ...secondChild, english: 'shared', russian: 'исправлено' },
    ])
    expect(vm.dataSource).toEqual([])
  })

  it('换代表后未编辑重试不扩散其他旧译文，显式新编辑才增加收敛目标', async () => {
    const representative = entry('representative', { english: 'shared', russian: '' })
    const firstChild = entry('first-child', {
      english: 'old first', russian: '俄文一',
    })
    const secondChild = entry('second-child', {
      english: 'old second', russian: '俄文二',
    })
    const originalRows = [representative, firstChild, secondChild]
    const vm = createVm([{ ...representative }])
    mockSaveResult([], [firstChild.id, secondChild.id])

    const first = await save(vm, {
      childrenById: new Map([[representative.id, [firstChild, secondChild]]]),
      originalRows,
    })

    expect(first.retryTargetsById.get(firstChild.id)).toEqual({ english: 'shared' })
    expect(vm.dataSource.map(({ id }) => id)).toEqual([firstChild.id])

    mockSaveResult([], [firstChild.id, secondChild.id])
    const retry = await save(vm, {
      childrenById: first.childrenById,
      retryTargetsById: first.retryTargetsById,
      originalRows,
    })

    expect(request.mock.calls[1][0].data).toEqual([
      { ...firstChild, english: 'shared' },
      { ...secondChild, english: 'shared' },
    ])
    expect(request.mock.calls[1][0].data[1].russian).toBe('俄文二')

    vm.editableData[firstChild.id].russian = '新俄文'
    mockSaveResult([firstChild.id, secondChild.id])
    await save(vm, {
      childrenById: retry.childrenById,
      retryTargetsById: retry.retryTargetsById,
      originalRows,
    })

    expect(request.mock.lastCall[0].data).toEqual([
      { ...firstChild, english: 'shared', russian: '新俄文' },
      { ...secondChild, english: 'shared', russian: '新俄文' },
    ])
    expect(vm.dataSource).toEqual([])
  })

  it('撤回失败目标后零候选保存会清理组内陈旧校验错误和目标值', async () => {
    const representative = entry('representative', {
      english: 'too long', russian: '',
    })
    const firstChild = entry('first-child', {
      english: 'one', russian: '', maxLength: 2,
    })
    const secondChild = entry('second-child', {
      english: 'two', russian: '', maxLength: 2,
    })
    const originalRows = [representative, firstChild, secondChild]
    const vm = createVm([{ ...representative }], ['toLong'])

    const first = await save(vm, {
      childrenById: new Map([[representative.id, [firstChild, secondChild]]]),
      originalRows,
    })

    expect(request).not.toHaveBeenCalled()
    expect(vm.cellErrors[firstChild.id].english).toContain('允许最大字符数为2')
    expect(vm.cellErrors[secondChild.id].english).toContain('允许最大字符数为2')
    expect(first.retryTargetsById.get(firstChild.id)).toEqual({ english: 'too long' })

    vm.editableData[firstChild.id].english = 'one'
    const retry = await save(vm, {
      childrenById: first.childrenById,
      retryTargetsById: first.retryTargetsById,
      originalRows,
    })

    expect(request).not.toHaveBeenCalled()
    expect(retry.retryTargetsById.get(firstChild.id)).toEqual({})
    expect(vm.cellErrors).toEqual({})
    expect(vm.editableData).toEqual({})
    expect(retry.remainingIds).toEqual([firstChild.id, secondChild.id])
  })

  it('没有实际改动时不发请求，保留原组和成员', async () => {
    const representative = entry('representative', { english: null, russian: null })
    const child = entry('child', { english: '', russian: '' })
    const vm = createVm([{ ...representative, english: '', russian: '' }])
    const childrenById = new Map([['representative', [{ ...child }]]])

    const result = await save(vm, { childrenById, originalRows: [representative, child] })

    expect(request).not.toHaveBeenCalled()
    expect(result.savedRecords).toEqual([])
    expect(result.childrenById).toEqual(childrenById)
    expect(result.remainingIds).toEqual(['representative', 'child'])
  })

  it('childrenById 为 null 时仍用原预翻译快照保存', async () => {
    const original = entry('legacy')
    const vm = createVm([{ ...original, english: '实际待保存' }])
    vm.preTranslateSnapshot = [original]
    mockSaveResult(['legacy'])

    const result = await save(vm, {
      childrenById: null,
      originalRows: vm.dataSource,
    })

    expect(request.mock.calls[0][0].data).toEqual([{ ...original, english: '实际待保存' }])
    expect(result.childrenById).toBeUndefined()
    expect(result.remainingCount).toBe(0)
  })
})

describe('批量编辑去重预翻译', () => {
  it('重复预翻译已写回工作行的译文时，仍向接口请求目标语种的新译文', async () => {
    const representative = entry('representative', { english: '' })
    const child = entry('child', { english: '', russian: representative.russian })
    const vm = createVm([{ ...representative, children: [child], index: 1 }])
    const config = { language: ['英文'], priority: 'shuyuku', grouped: true }
    request.mockImplementationOnce(async ({ data }) => ({
      data: { list: data.map((row) => ({ id: row.id, english: row.english || 'first' })) },
    }))
    await execute(vm, config)
    expect(vm.dataSource[0].english).toBe('first')

    // 既有接口只在请求的目标列为空时查找译文，否则原样返回已有值。
    request.mockImplementationOnce(async ({ data }) => ({
      data: { list: data.map((row) => ({ id: row.id, english: row.english || 'second' })) },
    }))
    await execute(vm, config)

    expect(vm.dataSource[0].english).toBe('second')
    expect(vm.dataSource[0].russian).toBe(representative.russian)
    expect(request.mock.lastCall[0].data).toEqual([{ ...representative, parentID: '' }])
    mockSaveResult(['representative', 'child'])

    const result = await save(vm, {
      childrenById: new Map([['representative', [child]]]),
      originalRows: [representative, child],
    })

    expect(result.savedRecords).toEqual([
      { ...representative, english: 'second' },
      { ...child, english: 'second' },
    ])
  })

  it('预翻译处理本次代表行，即使它是旧分组的子行', async () => {
    const representative = entry('representative', { parentID: 'legacy-parent' })
    const vm = createVm([{ ...representative }])
    request.mockImplementationOnce(async ({ data }) => ({
      data: {
        list: data.filter(({ parentID }) => !parentID)
          .map((row) => ({ id: row.id, english: row.english || 'breaker' })),
      },
    }))

    await execute(vm, { language: ['英文'], priority: 'shuyuku', grouped: true })

    expect(vm.dataSource[0]).toMatchObject({ english: 'breaker', parentID: 'legacy-parent' })
  })

  it('重复预翻译仅覆盖目标语种的草稿，清除该语种错误并保存到原组', async () => {
    const representative = entry('representative', { english: 'old', russian: '', maxLength: 4 })
    const child = entry('child', { english: 'old', russian: '', maxLength: 4 })
    const working = { ...representative, english: 'prev' }
    const vm = createVm([working], ['toLong'])
    vm.preTranslateSnapshot = [representative, child]
    await openSetEdit(working, ['english', 'russian'], vm)
    vm.editableData.representative.english = 'edit'
    vm.editableData.representative.russian = 'mine'

    const config = { language: ['英文'], priority: 'shuyuku', verifyMethods: ['toLong'], grouped: true }
    request.mockResolvedValueOnce({ data: { list: [{ id: 'representative', english: 'too long' }] } })
    await execute(vm, config)
    expect(vm.cellErrors.representative.english).toContain('允许最大字符数为4')
    vm.editableData.representative.russian = 'too long'
    await applyCell(vm, 'representative', 'russian')
    expect(vm.cellErrors.representative.russian).toContain('允许最大字符数为4')

    request.mockResolvedValueOnce({ data: { list: [{ id: 'representative', english: 'new', russian: 'ignored' }] } })
    await execute(vm, config)

    expect(vm.editableData.representative).toMatchObject({ english: 'new', russian: 'too long' })
    expect(vm.cellErrors.representative.english).toBeUndefined()
    expect(vm.cellErrors.representative.russian).toContain('允许最大字符数为4')
    vm.editableData.representative.russian = 'mine'
    await applyCell(vm, 'representative', 'russian')
    expect(vm.preTranslateSnapshot).toEqual([representative, child])
    expect(request.mock.calls.map(([requestConfig]) => ({
      url: requestConfig.url,
      ids: requestConfig.data.map(({ id }) => id),
    }))).toEqual([
      { url: '/entryInfo/preTranslate', ids: ['representative'] },
      { url: '/entryInfo/preTranslate', ids: ['representative'] },
    ])
    mockSaveResult(['representative', 'child'])

    const result = await save(vm, {
      childrenById: new Map([['representative', [{ ...child }]]]),
      originalRows: [representative, child],
    })

    expect(result.savedRecords).toEqual([
      { ...representative, english: 'new', russian: 'mine' },
      { ...child, english: 'new', russian: 'mine' },
    ])
    expect(result.remainingCount).toBe(0)
  })
})
