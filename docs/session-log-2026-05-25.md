# Session Log - 2026-05-25

## 今日工作总结

### 1) 项目运行状态

- 项目继续保持运行状态：Next.js dev server 与 task worker 均已在终端中运行。
- 后续接口验证按约定使用 `curl`，不再使用 Python 脚本做后端接口 smoke test，以减少上下文和输出体积。

### 2) 插帧工作区项目化设计落地

- 将插帧工作区从“普通文件夹上传”进一步明确为“普通路径 + 插帧项目”的模型。
- 普通文件夹用于路径组织；插帧项目用于承载训练素材、项目清单和后续插帧任务。
- 插帧项目默认结构约定为：

```text
project/
  original_images/
  result_images/
  manifest.json
```

- 其中 `original_images` 是显式展示的默认素材目录，用户可以进入该目录查看最终文件名，但不支持图片预览。

### 3) 插帧项目服务端能力

- 新增/完善插帧项目创建能力：
  - [`app/api/frame-workspace/create-project/route.ts`](../app/api/frame-workspace/create-project/route.ts)
  - [`lib/server/frame-workspace/fs.ts`](../lib/server/frame-workspace/fs.ts)
- 创建插帧项目时，会同步创建：
  - 工作区项目目录
  - 工作区下的 `original_images`
  - OSS-like 镜像目录下的 `original_images`
  - OSS-like 镜像目录下的 `result_images`
  - 项目 `manifest.json`
- OSS-like 项目根目录沿用：

```text
test_data/OSS/Projects/{user}/{workspacePath}
```

### 4) `original_images` 显式目录与自修复

- 在 [`lib/server/frame-workspace/fs.ts`](../lib/server/frame-workspace/fs.ts) 中补充项目目录检测与自修复逻辑。
- 当进入已有插帧项目时，如果缺少 `original_images`，服务端会自动补齐。
- 当进入项目的 `original_images` 子目录时，仍能识别父级项目 manifest，并展示对应 OSS-like 目录中的最终素材文件名。

### 5) 文件夹上传与训练页草稿跳转

- 上传文件夹时，要求当前路径必须位于插帧项目内。
- 文件会覆盖写入当前插帧项目的 `original_images` 目录。
- 上传完成后通过 sessionStorage 保存导入草稿，再跳转到训练页：

```text
/frame-train?draft=...
```

- 草稿读写逻辑位于 [`lib/frame-workspace/draft-client.ts`](../lib/frame-workspace/draft-client.ts)。
- 训练页通过 draft 自动回填项目路径，相关页面包括：
  - [`app/frame-train/page.tsx`](../app/frame-train/page.tsx)
  - [`components/frame-train-form.tsx`](../components/frame-train-form.tsx)

### 6) 普通路径与插帧项目图标区分

- 在 [`components/frame-workspace/explorer-icons.tsx`](../components/frame-workspace/explorer-icons.tsx) 中重新设计插帧项目图标。
- 普通文件夹保持文件夹图标。
- 插帧项目使用更接近“解决方案 / 项目工程”的图标风格，用于和普通路径明显区分。
- 在 [`app/globals.css`](../app/globals.css) 中增加项目条目的视觉强化样式。

### 7) 控制面板“进入训练”按钮

- 在 [`components/frame-workspace-browser.tsx`](../components/frame-workspace-browser.tsx) 中新增插帧项目条目的 `进入训练` 按钮。
- 该按钮只显示在 `entry.type === "project"` 的条目上，普通文件夹不显示。
- 点击后不会直接依赖 `project_path` query，而是复用现有 draft 流程：

```text
控制面板项目条目
  ↓ 点击“进入训练”
saveFrameImportDraft(...)
  ↓
/frame-train?draft=...
```

- 这样可以兼容当前训练页已支持的 `draft` 模式，也避免额外扩展 `/frame-train?project_path=...`。
- 为避免按钮点击触发行打开/选中行为，按钮点击中使用了事件阻止冒泡。

### 8) 插帧任务列表文案调整

- 在 [`app/frame-list/page.tsx`](../app/frame-list/page.tsx) 中，将原“新建任务”入口调整为“打开控制面板”。
- 页面副标题同步调整为说明：控制面板用于管理插帧项目、导入素材并发起任务。

### 9) 运行与接口验证

- 使用 `curl` 完成基础验证：

```bash
curl -sS -o /dev/null -w 'frame-workspace=%{http_code}\n' 'http://localhost:3000/frame-workspace'
curl -sS -o /dev/null -w 'frame-train-draft=%{http_code}\n' 'http://localhost:3000/frame-train?draft=curl-smoke-test'
curl -sS 'http://localhost:3000/api/frame-workspace/tree?path=&user_id=2' | head -c 300
```

- 验证结果：
  - `/frame-workspace` 返回 `200`
  - `/frame-train?draft=curl-smoke-test` 返回 `200`
  - `/api/frame-workspace/tree?path=&user_id=2` 返回有效 JSON
- 执行 `git diff --check` 通过。
- 针对 [`components/frame-workspace-browser.tsx`](../components/frame-workspace-browser.tsx) 与 [`app/globals.css`](../app/globals.css) 的 TypeScript 相关输出未发现新增错误。

### 10) 版本保存

- 已按用户要求保存当前版本。
- Git commit：

```text
0df02b3 feat: improve frame workspace project training flow
```

## 主要修改文件

- [`components/frame-workspace-browser.tsx`](../components/frame-workspace-browser.tsx)
- [`app/globals.css`](../app/globals.css)
- [`components/frame-workspace/explorer-icons.tsx`](../components/frame-workspace/explorer-icons.tsx)
- [`lib/frame-workspace/types.ts`](../lib/frame-workspace/types.ts)
- [`lib/frame-workspace/paths.ts`](../lib/frame-workspace/paths.ts)
- [`lib/frame-workspace/draft-client.ts`](../lib/frame-workspace/draft-client.ts)
- [`lib/server/frame-workspace/fs.ts`](../lib/server/frame-workspace/fs.ts)
- [`lib/frame-task-service.ts`](../lib/frame-task-service.ts)
- [`app/api/frame-workspace/create-project/route.ts`](../app/api/frame-workspace/create-project/route.ts)
- [`app/api/frame-workspace/upload-folder/route.ts`](../app/api/frame-workspace/upload-folder/route.ts)
- [`app/api/frame-workspace/delete-folder/route.ts`](../app/api/frame-workspace/delete-folder/route.ts)
- [`app/frame-list/page.tsx`](../app/frame-list/page.tsx)
- [`app/frame-train/page.tsx`](../app/frame-train/page.tsx)
- [`components/frame-train-form.tsx`](../components/frame-train-form.tsx)

## 当前结论

- 插帧工作区已经从普通文件夹管理升级为项目化控制面板。
- 普通路径与插帧项目有明确区分。
- 插帧项目默认具备 `original_images`，素材导入路径更加清晰。
- 用户可以从项目条目直接点击“进入训练”，通过 draft 自动带入项目路径进入训练页。
- 当前版本已通过基础 curl 验证并提交保存。
