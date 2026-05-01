# 项目启动说明（本机无 Docker）

更新时间：2026-05-01
适用项目：intelligent_edit-master

## 0. 环境前提

- 本机不使用 systemd 管理服务，请使用 `service` 命令。
- PostgreSQL 连接：`127.0.0.1:5432/animation_task_console`
- Redis 连接：`127.0.0.1:6379`

## 1. 启动 PostgreSQL

```bash
service postgresql start
```

健康检查：

```bash
pg_isready
```

数据库连通性检查：

```bash
psql "postgres://postgres:postgres@127.0.0.1:5432/animation_task_console" -Atc "select 1"
```

## 2. 启动 Redis

```bash
service redis-server start
```

健康检查：

```bash
redis-cli ping
```

预期返回：`PONG`

## 3. 启动项目服务

在项目根目录执行：

```bash
npm run dev
```

另开一个终端执行：

```bash
npm run worker:task
```

## 4. 访问地址

- 本机访问：`http://localhost:3000`

## 5. 常见问题

1. `systemctl` 报错：
   - 原因：当前环境无 systemd。
   - 处理：改用 `service postgresql start` 与 `service redis-server start`。

2. PostgreSQL 连接拒绝：
   - 先执行 `service postgresql start`
   - 再执行 `pg_isready`

3. Redis 无响应：
   - 先执行 `service redis-server start`
   - 再执行 `redis-cli ping`
