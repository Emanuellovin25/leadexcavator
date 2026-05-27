/**
 * In-memory priority queue for background FETCH_URL (Faza 6.49).
 * When concurrency is saturated, higher-priority URLs run before lower-priority waiters.
 */

/**
 * @param {number} maxConcurrent
 * @returns {{ enqueue: (run: () => Promise<unknown>, priority?: number) => Promise<unknown>, size: () => number, active: () => number }}
 */
export function createFetchQueue(maxConcurrent = 8) {
  let active = 0;
  let seq    = 0;
  /** @type {{ run: () => Promise<unknown>, priority: number, seq: number, resolve: (v: unknown) => void, reject: (e: unknown) => void }[]} */
  const pending = [];

  function highestIndex() {
    let best = 0;
    for (let i = 1; i < pending.length; i++) {
      const a = pending[i];
      const b = pending[best];
      if (a.priority > b.priority || (a.priority === b.priority && a.seq < b.seq)) {
        best = i;
      }
    }
    return best;
  }

  function pump() {
    while (active < maxConcurrent && pending.length > 0) {
      const job = pending.splice(highestIndex(), 1)[0];
      active++;
      job.run()
        .then(
          v => { job.resolve(v); },
          e => { job.reject(e); },
        )
        .finally(() => {
          active--;
          pump();
        });
    }
  }

  function enqueue(run, priority = 0) {
    return new Promise((resolve, reject) => {
      pending.push({ run, priority, seq: seq++, resolve, reject });
      pump();
    });
  }

  return {
    enqueue,
    size:   () => pending.length,
    active: () => active,
  };
}
