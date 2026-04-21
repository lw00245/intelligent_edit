import { join, normalize } from "path";

const DEFAULT_PROJECT_ROOT = "/root/autodl-tmp/Projects/next_js_pro";

export function getProjectRoot() {
  return normalize(process.env.NEXT_JS_PRO_ROOT?.trim() || DEFAULT_PROJECT_ROOT);
}

export function getTestDataOssRoot() {
  return normalize(join(getProjectRoot(), "test_data", "OSS"));
}

export function getRoleCardDatasetRoot() {
  return normalize(join(getTestDataOssRoot(), "Datasets", "role_card"));
}

export function getRoleModelOutputRoot() {
  return normalize(join(getProjectRoot(), "test_model"));
}
