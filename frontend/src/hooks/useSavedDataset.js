import { useEffect, useState } from "react";

export default function useSavedDataset(path, read) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ status: "loading", data: null });
  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    const timeout = setTimeout(() => controller.abort(), 6000);
    fetch(path, { signal: controller.signal, cache: "no-cache" })
      .then(response => {
        if (!response.ok) throw new Error("Saved data unavailable");
        return response.json();
      })
      .then(payload => {
        if (!disposed) setResult({ status: "ready", data: read(payload) });
      })
      .catch(() => {
        if (!disposed) setResult({ status: "error", data: null });
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      disposed = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [path, read, attempt]);

  function retry() {
    setResult({ status: "loading", data: null });
    setAttempt(count => count + 1);
  }

  return { ...result, retry };
}
