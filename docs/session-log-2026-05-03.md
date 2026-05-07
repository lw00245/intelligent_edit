# Session Log - 2026-05-03

## 今日目标

- 打通角色卡训练到插帧任务的路径链路。
- 修复角色卡训练提交参数与上游兼容问题（`train_data_meta`、输出目录规则）。
- 调整插帧页角色模型选择逻辑：前端展示名称，后端提交完整模型路径。
- 回退角色模型选择框为原生样式，并保留功能增强。

## 主要改动

### 1) 角色卡提交链路改造

文件：`app/api/role-task/submit/route.ts`

- 新增 `meta.json` 自动生成逻辑：从 `train` 目录图片文件生成条目并写入数据集根目录。
- 角色卡训练参数新增并传递：
  - `train_data_meta`
  - `train_data_dir` 改为数据集根目录（避免上游解析成 `train/train/...`）。
- 输出目录规则改为：`test_model/{username}/{taskname}`。
- 提交前清理同名输出目录，避免旧产物干扰。

### 2) 角色卡列表接口（按用户维度）

文件：`app/api/role-task/list/route.ts`

- 保留并修正 stale 任务自动失败逻辑。
- 最终返回改为仅当前用户任务：`items: ownItems`。

### 3) 插帧页面角色模型选择

文件：`components/frame-train-form.tsx`

- 角色模型选项来源改为运行时任务数据（成功状态兼容 `已完成` / `succeeded`）。
- 选项显示为角色名称（不显示完整路径）。
- 选项实际值仍为角色卡模型完整路径（`output_path`），用于提交 `base_lora`。
- 兼容历史回填：若当前值不在选项中，使用路径末段作为兜底显示名。
- 角色模型选择框样式已回退为原生 `select` 展示。

## 联调结论

- 角色卡任务成功记录已在数据库保存完整输出路径（`output_path` 与 `params_json.params.output_dir`）。
- 插帧任务提交时可将角色卡完整模型路径写入 `params_json.params.base_lora`。
- 插帧失败案例主要来自上游处理结果缺失（如：`段落1的帧frame_0005_1处理结果遗失`），非当前页面参数展示问题。

## 直连上游调试命令

```bash
curl -sS -X POST "http://127.0.0.1:8000/api/v1/tasks/submit" \
  -H "Content-Type: application/json" \
  -d '{
    "task_type": "pipeline",
    "task_name": "path_store_check",
    "params": {
      "project_path": "/root/autodl-tmp/Projects/next_js_pro/test_data/OSS/Projects/活泉_lw99",
      "images": [
        "/root/autodl-tmp/Projects/next_js_pro/test_data/OSS/Projects/活泉_lw99/original_images/0000.png",
        "/root/autodl-tmp/Projects/next_js_pro/test_data/OSS/Projects/活泉_lw99/original_images/0001.png",
        "/root/autodl-tmp/Projects/next_js_pro/test_data/OSS/Projects/活泉_lw99/original_images/0002.png"
      ],
      "frame_config": { "帧号": [1, 4, 7, 10] },
      "base_lora": "/root/autodl-tmp/Projects/next_js_pro/test_model/admin/mofan0502_pathfix2",
      "inference_config": { "需求": "加载" },
      "quantilizer_config": { "需求": "加载" }
    },
    "priority": 1
  }'
```

## 备注

- 工作区出现了本地生成文件 `tsconfig.tsbuildinfo`，本次不纳入提交。
