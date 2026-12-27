import { useCallback, useEffect, useRef } from "react";

/** Keeps the latest scheduled arguments and allows pointer/blur commits to flush them. */
export function useDebouncedTask<Args extends unknown[]>(
  task: (...args: Args) => void | Promise<void>,
  delayMs: number,
) {
  const taskRef = useRef(task);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const argsRef = useRef<Args | null>(null);
  taskRef.current = task;

  const cancel = useCallback(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
    argsRef.current = null;
  }, []);
  const flush = useCallback(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
    const args = argsRef.current;
    argsRef.current = null;
    return args ? Promise.resolve(taskRef.current(...args)) : Promise.resolve();
  }, []);
  const schedule = useCallback(
    (...args: Args) => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      argsRef.current = args;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void flush();
      }, delayMs);
    },
    [delayMs, flush],
  );

  useEffect(() => cancel, [cancel]);
  return { schedule, flush, cancel };
}
