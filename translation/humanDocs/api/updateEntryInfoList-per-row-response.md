# `/entryInfo/updateEntryInfoList` per-row 响应契约

> 后端已落地；前端适配以此为准。本文件在 `humanDocs/`，勿提交。

## 请求

- `POST /entryInfo/updateEntryInfoList`
- Body: `EntryInfoEntity[]`
- Query: `notes`（**已废弃**，兼容保留；前端固定传 `ENTRY_OPERATE_NOTES` /「编辑词条」等兜底串，业务勿再依赖用户自定义编辑原因）

## 响应（实测全成功）

```json
{
  "code": 200,
  "type": "OK",
  "data": {
    "list": [
      {
        "id": "01c8cd75-84cb-4519-aff0-4e4c2fb378e9",
        "message": "OK",
        "success": true
      }
    ],
    "totalNum": 1
  },
  "message": "更新完成",
  "operationObject": ""
}
```

## 字段

| 字段 | 含义 |
|------|------|
| `data.list[]` | per-row 结果 |
| `data.list[].id` | 词条 id |
| `data.list[].success` | 该行是否成功 |
| `data.list[].message` | 成功多为 `"OK"`；失败为可读错误 |
| `data.totalNum` | 本批条数 |

## 顶层码（与项目惯例一致）

| 场景 | code |
|------|------|
| 全成功 | 200 |
| 部分成功 | 203（拦截器放行） |
| 全失败 | 201（拦截器 reject） |
