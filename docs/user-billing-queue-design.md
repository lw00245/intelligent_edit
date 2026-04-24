# 用户管理与计费队列设计（V1）

## 1. 目标

本设计用于支撑以下核心业务：

- 用户注册登录（用户名、密码）
- 余额/额度管理
- 支付充值
- 插帧任务执行
- 用户点击下载时自动扣费
- Redis 任务队列管控

设计原则：

- 不做过度复杂的分布式事务
- PostgreSQL 作为业务真相数据
- Redis 仅做队列与并发管控
- 所有扣费动作必须可审计、可幂等

---

## 2. 总体架构

- Next.js API：接收请求、鉴权、写库、入队
- PostgreSQL：用户、余额、支付、任务、扣费流水
- Redis + BullMQ：任务排队、重试、并发限制
- Worker：消费任务，执行模型推理，回写任务状态
- OSS：输入输出文件存储

简化的数据流：

1. 用户提交任务 -> 写 `task_job(queued)` -> 入 Redis 队列
2. Worker 执行 -> 成功后写 `task_job(succeeded)` + 输出路径
3. 用户点击下载 -> 服务端校验任务归属和状态 -> 自动扣费 -> 签发下载链接

---

## 3. 数据库设计（精简版）

> 数据库建议：PostgreSQL 15+

### 3.1 users（用户）

用途：登录身份。

关键字段：

- `id` bigint PK
- `username` varchar(64) UNIQUE NOT NULL
- `password_hash` text NOT NULL（Argon2id）
- `status` smallint NOT NULL DEFAULT 1（1 正常，0 禁用）
- `created_at` timestamptz
- `updated_at` timestamptz

### 3.2 user_wallet（用户钱包）

用途：保存当前可用余额。

关键字段：

- `user_id` bigint PK, FK -> users.id
- `balance_credits` bigint NOT NULL DEFAULT 0（余额，整数）
- `updated_at` timestamptz

约束：

- `balance_credits >= 0`

### 3.3 wallet_ledger（钱包流水）

用途：审计每一次余额变更。

关键字段：

- `id` bigserial PK
- `user_id` bigint FK
- `change_type` varchar(20)（recharge/consume/refund/adjust）
- `delta_credits` bigint（正加负减）
- `balance_after` bigint
- `source_type` varchar(20)（payment/download_charge/manual）
- `source_id` varchar(64)（订单号或任务ID）
- `idempotency_key` varchar(128) UNIQUE
- `created_at` timestamptz

### 3.4 payment_order（支付订单）

用途：充值主订单。

关键字段：

- `id` uuid PK
- `user_id` bigint FK
- `out_trade_no` varchar(64) UNIQUE
- `provider` varchar(20)
- `amount_cents` bigint（单位分）
- `credits_to_add` bigint（充值对应额度）
- `status` varchar(20)（pending/paid/failed/closed）
- `provider_trade_no` varchar(128)
- `created_at` timestamptz
- `updated_at` timestamptz

### 3.5 task_job（任务）

用途：插帧任务主记录。

关键字段：

- `id` uuid PK
- `user_id` bigint FK
- `status` varchar(20)（queued/running/succeeded/failed/canceled）
- `input_uri` text
- `output_uri` text
- `queue_name` varchar(64)
- `attempt_count` int DEFAULT 0
- `max_attempts` int DEFAULT 3
- `last_error` text
- `created_at` timestamptz
- `started_at` timestamptz
- `finished_at` timestamptz

索引建议：

- `(user_id, created_at desc)`
- `(status, created_at)`

### 3.6 download_charge（下载扣费记录）

用途：保证“每个任务最多扣一次费”。

关键字段：

- `id` bigserial PK
- `task_id` uuid UNIQUE NOT NULL
- `user_id` bigint FK
- `charge_status` varchar(20)（charged/failed/refunded）
- `charge_credits` bigint NOT NULL
- `ledger_id` bigint FK -> wallet_ledger.id
- `download_token` varchar(128)
- `token_expire_at` timestamptz
- `download_count` int DEFAULT 0
- `created_at` timestamptz
- `updated_at` timestamptz

幂等约束：

- 任务维度唯一：`task_id UNIQUE`
- 流水幂等：`wallet_ledger.idempotency_key = charge:<task_id>`

---

## 4. Redis 队列管控（V1）

> 建议库：BullMQ

### 4.1 队列

- `q:task:normal`：普通任务
- `q:task:high`：高优先任务（可选）
- `q:task:dlq`：死信队列

### 4.2 关键 Key

- `lock:task:<task_id>`：任务执行锁，防重复消费
- `lim:user:<user_id>:running`：用户并发计数
- `hb:task:<task_id>`：心跳（可选）

### 4.3 建议参数

- Worker 并发：8
- 重试次数：3
- 退避：5s, 20s, 60s
- 超时：15 分钟

---

## 5. 核心流程

### 5.1 用户注册

1. 创建 `users`
2. 同事务创建 `user_wallet(balance_credits=0)`

### 5.2 提交插帧任务

1. 鉴权通过
2. 写 `task_job(status=queued)`
3. 任务投递到 Redis 队列
4. 返回 `task_id`

### 5.3 Worker 执行任务

1. 从 Redis 获取任务
2. 使用 `lock:task:<task_id>` 抢锁
3. 更新任务为 `running`
4. 调模型执行并上传输出文件到 OSS
5. 成功则更新 `succeeded + output_uri`
6. 失败则增加 `attempt_count`，按重试策略重入队，超限进 DLQ

### 5.4 点击下载自动扣费（关键）

触发点：用户点击下载按钮时。

事务步骤：

1. 校验任务归属当前用户，且状态为 `succeeded`
2. 查询 `download_charge`：
   - 若已存在 `charged`，直接返回下载 token，不重复扣费
   - 若不存在，继续扣费
3. 锁定 `user_wallet` 行（`FOR UPDATE`）
4. 检查余额是否足够
5. 扣减余额，写 `wallet_ledger`（`idempotency_key=charge:<task_id>`）
6. 写入 `download_charge(charged)`
7. 生成短期下载 token 并返回

失败处理：

- 余额不足：返回 402，不签发下载链接
- 任一步骤失败：事务回滚，保证不出现“扣了费却没记录”

---

## 6. 接口建议（最小集）

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/wallet`
- `POST /api/payment/create-order`
- `POST /api/payment/callback`
- `POST /api/tasks`
- `GET /api/tasks/:id`
- `POST /api/tasks/:id/download`（内部执行扣费并返回下载 URL）

---

## 7. 安全与风控

- 密码只存 Argon2id 哈希
- 金额统一用整数分，额度用整数点
- 下载链接使用短期签名（例如 5 分钟）
- 每个任务只允许同一用户访问
- 关键表必须保留 `created_at/updated_at`

---

## 8. V1 交付清单

第一阶段（可上线）：

- 用户、钱包、流水、订单、任务、下载扣费 6 张表
- Redis 任务队列 + Worker + 重试 + DLQ
- 点击下载自动扣费，幂等可用

第二阶段（增强）：

- 套餐价目表
- 优惠券/活动价
- 管理台人工调账
- 任务 SLA 与告警看板

---

## 9. 非目标（V1 不做）

- 多租户复杂资源隔离策略
- 跨区域多活队列
- 自动财务对账系统

以上能力在业务稳定后再演进。

---

## 10. 本项目落地步骤（当前仓库）

本仓库已经提供了最小可运行骨架：

- 数据库初始化 SQL：`db/sql/v1_init.sql`
- 队列提交模式：`FRAME_TASK_SUBMIT_MODE=queue`
- Worker 入口：`npm run worker:frame-task`

推荐启动顺序：

1. 启动 PostgreSQL 与 Redis
2. 执行建表 SQL
3. 启动 Python 模拟服务（`ANIMATE_TASK_API_BASE` 指向该服务）
4. 启动 Next.js
5. 启动 Worker

示例命令：

```bash
cp .env.example .env.local
psql "$POSTGRES_URL" -f db/sql/v1_init.sql
npm run dev
npm run worker:frame-task
```

模式说明：

- `direct`：与历史一致，前端提交后直接请求 Python 服务
- `queue`：先写 `task_job` 并入 Redis，由 Worker 异步提交到 Python 服务

建议先在 `direct` 模式验证功能，再切 `queue` 模式进行联调。

### 10.1 钱包与下载扣费联调

已新增最小钱包接口：

- `GET /api/wallet`：查询余额
- `POST /api/wallet/mock-recharge`：模拟充值

请求用户默认为 `user_id=1`，也支持通过 `x-user-id` 传入。

示例：

```bash
curl -s "http://localhost:3000/api/wallet?user_id=1"
curl -s -X POST "http://localhost:3000/api/wallet/mock-recharge?user_id=1" \
   -H "Content-Type: application/json" \
   -d '{"credits": 200}'
```

下载扣费规则（当前实现）：

- 仅在 `FRAME_TASK_SUBMIT_MODE=queue` 时启用
- 点击下载时，按 `project_path` 定位当前用户最新已完成任务
- 首次下载扣费，后续下载同任务不重复扣费（幂等）
- 余额不足返回 HTTP `402`

可调整单次下载扣费额度：

- `DOWNLOAD_COST_CREDITS`，默认 `10`

### 10.2 支付模拟接口（最简版）

已新增两个后端接口：

- `POST /api/payment/create-order`：创建待支付订单
- `POST /api/payment/mock-callback`：模拟支付成功回调并入账

示例：

```bash
# 1) 创建订单
curl -s -X POST "http://localhost:3000/api/payment/create-order?user_id=1" \
   -H "Content-Type: application/json" \
   -d '{"amount_cents": 1000, "credits_to_add": 120, "provider": "mock"}'

# 2) 用上一步返回的 out_trade_no 回调入账
curl -s -X POST "http://localhost:3000/api/payment/mock-callback" \
   -H "Content-Type: application/json" \
   -d '{"out_trade_no": "MOCK..."}'
```

说明：

- 回调接口是幂等的：同一订单重复回调不会重复加余额
- 全程只改后端接口，不涉及页面样式与内容

在当前机器没有 PostgreSQL 时，可开启内存模式：

- `.env.local` 设置 `BILLING_MOCK_MODE=1`
- 此时 `wallet` 与 `payment` 接口使用进程内内存存储（重启服务会清空）