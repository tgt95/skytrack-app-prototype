const test = require("node:test");
const assert = require("node:assert/strict");
const { resolvePublicAssetUrl, setPublicAssetBaseUrl } = require("../src/shared/public-asset-url.ts");

test("public asset URLs follow the app base and preserve external URLs", () => {
  setPublicAssetBaseUrl("/");
  assert.equal(resolvePublicAssetUrl("/avatars/tuan-trinh.png"), "/avatars/tuan-trinh.png");

  setPublicAssetBaseUrl("/skytrack-app-prototype/");
  assert.equal(resolvePublicAssetUrl("/avatars/tuan-trinh.png"), "/skytrack-app-prototype/avatars/tuan-trinh.png");

  setPublicAssetBaseUrl("/skytrack-mission-studio/");
  assert.equal(resolvePublicAssetUrl("/avatars/tuan-trinh.png"), "/skytrack-mission-studio/avatars/tuan-trinh.png");
  assert.equal(
    resolvePublicAssetUrl("/skytrack-mission-studio/avatars/tuan-trinh.png"),
    "/skytrack-mission-studio/avatars/tuan-trinh.png",
  );
  assert.equal(resolvePublicAssetUrl("https://cdn.example/avatar.png"), "https://cdn.example/avatar.png");
  assert.equal(resolvePublicAssetUrl("//cdn.example/avatar.png"), "//cdn.example/avatar.png");
  assert.equal(resolvePublicAssetUrl("avatars/tuan-trinh.png"), "avatars/tuan-trinh.png");
});
