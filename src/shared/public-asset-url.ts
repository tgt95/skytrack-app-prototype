export function resolvePublicAssetUrl(src: string, baseUrl: string): string {
  if (!src.startsWith("/") || src.startsWith("//")) return src;

  const normalizedBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  if (normalizedBaseUrl !== "/" && src.startsWith(normalizedBaseUrl)) return src;

  return `${normalizedBaseUrl}${src.slice(1)}`;
}
