# Session Log - 2026-05-10

## 今日启动内容（精简）

### 1) 环境与前提

- 本地 3000 端口服务已在运行（用于对外转发）。
- 工具可用性检查通过：
  - `pm2` 可用（版本 `7.0.1`）。
  - `cpolar` 可用（路径 `/usr/local/bin/cpolar`）。

### 2) 代理转发启动

- 目标：将本地 `3000` 端口通过 cpolar 对外暴露。
- 启动方式（PM2 托管）：
  - `pm2 start "cpolar http 3000" --name my-proxy`
  - `pm2 start "cpolar http 8080" --name my-proxy`
- 结果：`my-proxy` 进程状态 `online`。

### 3) 隧道访问地址

- 通过本地 cpolar 面板确认到当前公网地址：
  - `http://c9e4d8e.r23.cpolar.top`
  - `https://c9e4d8e.r23.cpolar.top`
- 对应本地映射：`http://localhost:3000`。

### 4) 重启持久化检查

- 已有 PM2 dump（`dump.pm2` 存在）。
- 但未检测到开机自启服务（`pm2-root` init/systemd 均未配置）。
- 当前结论：
  - 关机重启后，`my-proxy` 不会自动恢复。

### 5) 后续执行建议

- 配置开机自启（root 场景）：
  - `pm2 startup initd -u root --hp /root`
  - `pm2 save`
- 校验：`service pm2-root status`
