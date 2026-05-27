# Session Log - 2026-05-27

## 今日工作总结

### 1) 项目启动

- 启动 PostgreSQL、Redis、Next.js dev server、task worker，所有服务正常运行。

### 2) 重写插帧任务详情页「每帧数据预览」

- **需求**：原始数据与量化数据按帧号顺序合并到一个页面展示，支持按文件来源筛选，原始文件删除置灰。
- **修改文件**：[`components/frame-image-viewer.tsx`](../components/frame-image-viewer.tsx)

#### 改动要点

| 项目 | 旧实现 | 新实现 |
|------|--------|--------|
| 数据加载 | 单选 Tab（原始 / 量化）分别请求 | `Promise.all` 同时请求两路 API，合并一份列表 |
| 排序 | 按文件名 | 按**帧号**升序，同帧号原始在前量化在后 |
| 筛选栏 | 「原始数据 / 结果量化数据」Tab 切换 | 「全部 / 原始 / 量化」三联筛选按钮 |
| 列表列定义 | 缩略图 / 帧名称 / 状态 / 操作 | 缩略图 / 帧名称 / **文件来源** / 操作 |
| 删除操作 | 仅量化文件出现删除按钮 | 原始文件删除按钮置灰（`opacity: 0.6`, `cursor: not-allowed`） |
| 预览 / 下载 | 保持不变 | 保持不变 |

#### 关键实现细节

- **`parseFrameNumber`**：量化文件匹配 `frame_\d+_` 前缀，原始文件匹配前导数字，提取帧号用于排序。
- **`sortFrameFiles`**：三级排序规则：
  1. 帧号小的排前
  2. 同帧号 `original` 排前、`quantized` 排后
  3. 文件名 `localeCompare` 兜底
- **`loadAll`**：`Promise.all` + `/api/frame-task/images` + `/api/frame-task/preview-images`，合并后排序。
- **筛选**：仅对 `allFiles` 做 `Array.filter`，不触发重新请求。

### 运行状态

- Next.js dev server 编译成功 `✓ Compiled in 69ms`，无报错。
- 所有服务运行正常，改动可直接刷新页面验证。

## 主要修改文件

- [`components/frame-image-viewer.tsx`](../components/frame-image-viewer.tsx) — 重写 `FrameDataPreview` 组件

## 当前结论

- 插帧任务详情页每帧数据预览功能已完成，效果符合预期。
- 原始/量化数据合并展示、帧号排序、文件来源筛选、原始删除置灰正常。

### 3) 刷新按钮位置与布局优化（后续调整）

- **问题**：刷新按钮最初放在"每帧数据预览"标题右侧，视觉上别扭。
- **调整**：将刷新按钮移至筛选栏（全部/原始/量化）左侧，与标题处于同一 `row-between` 行，左右分布。
- **修改文件**：
  - [`app/frame-train/page.tsx`](../app/frame-train/page.tsx) — 移除面板标题栏的刷新按钮，交由组件内部处理标题行
  - [`components/frame-image-viewer.tsx`](../components/frame-image-viewer.tsx) — 在 `FrameDataPreview` 内自建标题+刷新+筛选的同一行布局

### 4) 表格可视区域高度调大

- **问题**：`maxHeight: 420` 只能显示约 5 行，20 多张图片大部分被隐藏，用户误以为只加载了 4 张。
- **调整**：将 `.table-body` 的 `maxHeight` 从 `420` 改为 `600`，现在可视区域可显示约 7-8 行。
- **修改文件**：[`components/frame-image-viewer.tsx`](../components/frame-image-viewer.tsx)

### 5) 撤销误改的弹窗模式

- **问题**：误将 `FrameDataPreview` 改为模态弹窗（摘要+点击查看），用户要求恢复为内联表格。
- **恢复**：`FrameDataPreview` 恢复为内联表格（filter bar + scrollable table-body），`app/frame-train/page.tsx` 恢复为双区块布局（任务配置 + 每帧预览）。
- **修改文件**：
  - [`components/frame-image-viewer.tsx`](../components/frame-image-viewer.tsx)
  - [`app/frame-train/page.tsx`](../app/frame-train/page.tsx)

## 当前结论

- 每帧数据预览区域为内联表格，标题/刷新/筛选按钮在同一行，表格可视高度 600px。
- 原始/量化合并、帧号排序、来源筛选、删除置灰均正常工作。