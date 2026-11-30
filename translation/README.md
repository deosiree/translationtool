# translation

人类文档在 `humanDocs/`（原 `docs/`）。Harness 工作流在 `docs/`（本地，不入库）。

## nodejs version
```
V26.13.1
```

## Project setup
```
pnpm install
```

只开发网页版时，可用 `pnpm install --frozen-lockfile --ignore-scripts` 跳过安装脚本，无需下载 Electron 二进制。

### Compiles and hot-reloads for development
```
pnpm run serve
```

### Compiles and minifies for production
```
pnpm run build
```

### Lints and fixes files
```
pnpm run lint
```

### Customize configuration
See [Configuration Reference](https://cli.vuejs.org/config/).
