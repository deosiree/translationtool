/**
 * 生成去除表格展示字段的词条副本，供分组、预翻译与保存接口使用。
 * @param {Object} row 工作行或持久化快照。
 * @returns {Object} 可提交的扁平词条。
 */
export function copyFlatEntry(row) {
  const { children: _children, index: _index, groupCount: _groupCount, ...record } = row;
  return record;
}

/**
 * 用分组接口返回的 ID 建立代表行到子行的关系，子行沿用本地原词条内容。
 * @param {Object[]} rows 分组请求覆盖的原词条。
 * @param {Object[]} representatives 接口返回的代表行及其 children。
 * @returns {Map} 代表行 ID 到子行的映射。
 */
export function resolveBatchEditGroups(rows, representatives) {
  if (!Array.isArray(representatives)) {
    throw new Error("未收到有效的词条分组结果");
  }

  const ungrouped = new Map(rows.map((row) => [String(row.id), row]));
  if (ungrouped.size !== rows.length) {
    throw new Error("原始工作表包含重复的词条 ID");
  }
  const childrenById = new Map();
  for (const representative of representatives) {
    const children = representative?.children ?? [];
    if (!Array.isArray(children)) {
      throw new Error("词条分组的成员格式有误");
    }
    const [parent, ...members] = [representative, ...children].map((entry) => {
      const id = String(entry?.id);
      const row = ungrouped.get(id);
      if (entry?.id == null || !row) {
        throw new Error("词条分组包含未知或重复的成员");
      }
      ungrouped.delete(id);
      return row;
    });
    childrenById.set(parent.id, members);
  }

  if (ungrouped.size) {
    throw new Error("词条分组未覆盖全部原始词条");
  }
  return childrenById;
}
