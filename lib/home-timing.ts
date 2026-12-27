export function logHomeTiming(part: string, startedAt: number) {
  console.info(`home ${part}=${Date.now() - startedAt}ms`);
}
