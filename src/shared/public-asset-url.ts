let publicBaseUrl = "/";

export function setPublicAssetBaseUrl(baseUrl: string): void {
  publicBaseUrl = baseUrl;
}

export function resolvePublicAssetUrl(src: string): string {
  if (!src.startsWith("/") || src.startsWith("//")) return src;

  const normalizedBaseUrl = publicBaseUrl.endsWith("/") ? publicBaseUrl : `${publicBaseUrl}/`;
  if (normalizedBaseUrl !== "/" && src.startsWith(normalizedBaseUrl)) return src;

  return `${normalizedBaseUrl}${src.slice(1)}`;
}
