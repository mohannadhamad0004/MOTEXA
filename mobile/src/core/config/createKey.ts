/** One operation identity per unchanged submission, including a retry after a lost response. */
export function createSubmissionKey() {
  let current: { body: string; key: string } | undefined;
  return (input: unknown) => {
    const body = JSON.stringify(input) ?? "";
    if (current && current.body === body) return current.key;
    const key = globalThis.crypto?.randomUUID?.() ??
      [Date.now(), Math.random(), Math.random()].map(value => value.toString(36)).join("-");
    current = { body, key };
    return key;
  };
}
