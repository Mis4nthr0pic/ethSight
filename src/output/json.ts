import { safeJsonStringify } from "../utils/format.js";

export function renderJson(value: unknown): string {
  return safeJsonStringify(value, 2);
}
