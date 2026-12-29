export function isOptionalList(value: unknown, itemGuard: (item: unknown) => boolean): boolean {
  return value === undefined || (Array.isArray(value) && value.every(itemGuard));
}

export function isAIModelId(value: unknown): boolean {
  return typeof value === "string" && value.length > 0 && value.length <= 128;
}
