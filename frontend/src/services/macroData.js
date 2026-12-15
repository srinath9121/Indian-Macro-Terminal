import { fetchApi } from "./api";

export function getMacroIndicators() {
  return fetchApi("/macro");
}
