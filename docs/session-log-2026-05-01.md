# Session Log - 2026-05-01 (compressed)

## Summary
- Booted services: Next.js dev, Worker, Redis, Postgres.
- Added user-scoped upload paths for role/frame uploads; multipart user id resolved from cookie.
- Frame upload path now uses username + taskName + episode + scene + shot + layer.
- Frame form shows full server upload path; role form already shows dataset_path.
- Reviewed role task status flow: BullMQ worker submits to upstream and polls (not cron).

## Changes
- Upload paths include username for both role and frame uploads.
- Frame upload API requires task metadata and builds the composite path.
- Frame form sends metadata with upload and validates inputs.

## Notes
- Redis version warning: 6.0.16 < 6.2.0 (non-blocking).
- Pending tasks list expanded (see memory).
