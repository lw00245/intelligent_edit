# Session Log - 2026-04-27

## 目标
修复角色训练链路中的上传/提交/登录/队列稳定性问题，确保用户 `allen` 可稳定提交任务并得到可读响应。

## 核心问题与根因
1. 上传报错 `Failed to parse body as FormData`
- 根因：中间件改写请求头导致 multipart 解析异常。

2. 提交报错 `Unexpected token 'I' ... is not valid JSON` / `connection closed`
- 根因A：服务端返回 500 非 JSON 时前端直接 JSON.parse 崩溃。
- 根因B：Redis/BullMQ 连接抖动触发未处理错误事件，HTTP 响应中断。
- 根因C：Redis 客户端缓存了 `status=end` 的失效连接，后续 enqueue 持续报 `Connection is closed`。

3. 历史任务长期显示“训练中/排队中”
- 根因：队列消费异常后状态未被及时回收。

4. 新任务失败但原因不清晰
- 根因：提交前未校验数据集目录与 `meta.json`，导致任务创建后在执行阶段才失败。

## 已实施修复
1. 上传链路
- 对 multipart 请求在中间件中旁路，避免破坏 FormData。
- 提高代理体积限制（100MB）。

2. 提交链路稳健性
- 前端提交接口响应解析改为 text-first + JSON fallback，避免解析崩溃。
- BullMQ Queue 增加 `error` 监听，避免未处理事件中断请求。
- enqueue 失败场景增加队列重建+重试。
- Redis 客户端检测到 `status=end` 自动重建连接。

3. 状态一致性
- role 列表/单项接口增加 stale 任务状态回收逻辑。
- 清理了 `allen` 账户历史 `queued` 脏任务为 `failed`（带原因）。

4. 提交前数据校验（关键新增）
- 在角色任务提交 API 增加前置校验：
  - `dataset_path` 映射目录必须存在。
  - `meta.json` 必须存在。
- 校验失败直接返回 `400` + 清晰错误信息，且不写入任务表。

## 关键代码变更点
- `middleware.ts`: multipart 请求绕过 header 注入。
- `next.config.ts`: `experimental.proxyClientMaxBodySize = "100mb"`。
- `components/role-train-form.tsx`: 提交响应鲁棒解析。
- `components/frame-train-form.tsx`: 提交响应鲁棒解析。
- `lib/server/redis.ts`: 失效连接自动重建。
- `lib/server/task-queue.ts`: Queue error 监听 + rebuild/retry。
- `app/api/role-task/list/route.ts`: stale queued/pending 自动失败化。
- `app/api/role-task/item/[taskId]/route.ts`: 单任务状态回收。
- `app/api/role-task/submit/route.ts`: 数据集目录/meta.json 前置校验 + 400 返回。

## 本次最终验证结果
1. `allen` 提交接口已可稳定返回完整 JSON，不再 `connection closed`。
2. 新上传数据集 `MoFan_liwei_132dd` 已被识别，目录包含 `meta.json`。
3. `mofan` 最新任务状态为 `running`（已启动）。
4. 对无 `meta.json` 的 `test_folder` 提交会返回 `400`，并且数据库不写入任务记录。

## 数据路径规则（防踩坑）
- 提交时填逻辑路径：`/OSS/Datasets/<folder>`
- 实际映射目录：`/root/autodl-tmp/Projects/next_js_pro/test_data/OSS/Datasets/role_card/<folder>`

## 下次恢复排查最短步骤
1. 看服务是否在线（Next/Redis/Worker）。
2. 提交前先确认数据目录存在且有 `meta.json`。
3. 若提交异常，先看接口响应体是否为 JSON（text-first 解析）。
4. 查询 `task_job` 最近记录，确认是入库前失败还是入库后队列失败。

## 快速命令备忘
```bash
# 查看 allen 最近任务
psql "postgres://postgres:postgres@127.0.0.1:5432/animation_task_console" -Atc \
"select id,name,status,last_error,upstream_task_id,created_at from task_job where user_id=2 order by created_at desc limit 10;"

# 查看最近上传的数据路径缓存
cat /tmp/next_role_latest_dataset_path.txt

# 检查某数据集是否包含 meta.json
ls -la /root/autodl-tmp/Projects/next_js_pro/test_data/OSS/Datasets/role_card/<folder>/meta.json
```
