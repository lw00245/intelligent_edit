# Session Log - 2026-05-31

## 今日工作总结

### 1) 插帧任务上传文件路径自动解析

- **需求**：上传文件夹时，若文件夹名符合 `{剧集}_{场景}_{镜头}_{图层}` 格式，自动解析并填写到插帧任务详情页的剧集/场景/镜头/图层字段；若格式不匹配则留白，不自动填充。
- **新增文件**：
  - [`lib/frame-workspace/parse-path.ts`](../lib/frame-workspace/parse-path.ts) — 路径解析工具函数

#### 解析规则

| 模式 | 示例 | episode | scene | shot | layer |
|------|------|---------|-------|------|-------|
| 标准前缀 | `AD_SC_02_SH_017_FG_L01` | `AD` | `SC_02` | `SH_017` | `FG_L01` |
| 精确四段 | `EP01_SCENE01_SHOT01_LAYERA` | `EP01` | `SCENE01` | `SHOT01` | `LAYERA` |
| 不匹配 | `random_folder` | — | — | — | —（留白） |

- 识别 `SC`（场景）、`SH`（镜头）、`FG/BG/FX/MG/CH`（图层）作为分段标记。
- 解析前会自动去除 `{}` 花括号占位符，避免残留。

#### 前端改动

- **直接上传**（`components/frame-train-form.tsx`）：用户选择文件夹后，提取根文件夹名并尝试解析。解析成功则自动填充五个字段；失败则仅把「项目名称」设为文件夹名，其余留白。
- **工作区导入**（`components/frame-workspace-browser.tsx`）：从工作区浏览器导入文件夹时，同样解析本地文件夹名，将结果写入导入草稿（draft），跳转详情页后自动带出。

#### 后端改动

- **提交接口**（`app/api/frame-task/submit/route.ts`）：新增 `parseProjectMetaFromPath`，从 `original_images` 所在路径向上回溯 5 层（`projectName/episode/scene/shot/layer`），解析出的元数据随 `params_json` 持久化到数据库，供后续回显使用。
- **详情接口**（`app/api/frame-task/item/[taskId]/route.ts`）：回显时优先从 `params_json.params` 中读取 `project_name/episode/scene/shot/layer`，其次再回退到路径解析，确保用户手动修改后的值不会丢失。

### 2) 修复「插帧任务 · undefined」标题

- **问题**：历史任务回填时，若 `task` 为空，`task?.name` 返回 `undefined`，标题拼接为「插帧任务 · undefined」。
- **修复**（`app/frame-train/page.tsx`）：增加空值判断，仅在有任务名时显示后缀，否则标题为「插帧任务」。

### 3) 版本保存

- 所有改动已提交到 `chore/remote-push-20260510` 分支。

## 主要修改文件

- `lib/frame-workspace/parse-path.ts` — 新增：文件夹名解析工具
- `components/frame-train-form.tsx` — 上传时自动填充分镜信息
- `components/frame-workspace-browser.tsx` — 导入时自动填充分镜信息
- `app/api/frame-task/submit/route.ts` — 提交时持久化路径解析元数据
- `app/api/frame-task/item/[taskId]/route.ts` — 详情回显优先取持久化值
- `app/frame-train/page.tsx` — 修复 undefined 标题

## 当前结论

- 插帧任务上传文件夹支持智能解析 `剧集_场景_镜头_图层` 命名格式，自动回填表单。
- 解析失败时表单留白，避免错误填充。
- 后端持久化元数据，保证任务详情页回填准确。
