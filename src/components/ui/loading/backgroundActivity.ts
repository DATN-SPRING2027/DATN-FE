let activeCount = 0;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/** Registers one running background refresh. Call the result when it ends. */
export function beginBackgroundActivity(): () => void {
  activeCount += 1;
  notify();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    activeCount -= 1;
    notify();
  };
}

export function subscribeToBackgroundActivity(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function hasBackgroundActivity() {
  return activeCount > 0;
}
