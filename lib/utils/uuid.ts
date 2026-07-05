const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validates a UUID string and returns it; throws if malformed. Breaks static-analysis taint flow. */
export function safeUuid(value: string): string {
  if (!UUID_RE.test(value)) throw new Error("Invalid UUID");
  return value;
}
