const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "./mission-insights-report-data" && parent?.filename.includes("mission-insights-report-media-")) {
    return {
      asRecord: (value) => (typeof value === "object" && value !== null && !Array.isArray(value) ? value : {}),
      asRecords: (value) =>
        Array.isArray(value) ? value.filter((item) => typeof item === "object" && item !== null) : [],
      modelForId: () => null,
      numberValue: (value) => (typeof value === "number" && Number.isFinite(value) ? value : null),
      reportArtifacts: () => [],
      textValue: (value, fallback = "") => (typeof value === "string" && value ? value : fallback),
    };
  }
  if (
    request === "./mission-insights-simulated-captures" &&
    parent?.filename.includes("mission-insights-report-media-")
  ) {
    return { missionCapturePreview: () => null };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { sanitizedReportPath } = require("../src/features/mission-insights/mission-insights-report-media-path.ts");
const { buildCaptureEvents } = require("../src/features/mission-insights/mission-insights-report-media-playback.ts");
Module._load = originalLoad;
const {
  missionInsightsTabSearch,
  missionReportHref,
  parseMissionInsightsReportTab,
} = require("../src/shared/mission-report-url.ts");

test("report paths keep run-relative files and redact other absolute locations", () => {
  assert.equal(sanitizedReportPath({ availability: { location: "/runs/demo/images/a.jpg" } }), "images/a.jpg");
  assert.equal(sanitizedReportPath({ availability: { location: "/tmp/a.jpg" } }), "a.jpg");
  assert.equal(sanitizedReportPath({ uri: "sample://runs/demo/output/report.json" }), "output/report.json");
});

test("report capture events include recording boundaries and exclude outside captures", () => {
  const captures = [
    { id: "before", captureTime: 9, name: "Before", imageUrl: "/before.jpg" },
    { id: "start", captureTime: 10, name: "Start", imageUrl: "/start.jpg" },
    { id: "middle", captureTime: 14, name: "Middle", imageUrl: "/middle.jpg" },
    { id: "end", captureTime: 20, name: "End", imageUrl: "/end.jpg" },
    { id: "after", captureTime: 21, name: "After", imageUrl: "/after.jpg" },
  ];
  const events = buildCaptureEvents(captures, 10, 10);
  assert.deepEqual(
    events.map(({ item, offset }) => [item.id, offset]),
    [
      ["start", 0],
      ["middle", 4],
      ["end", 10],
    ],
  );
  assert.deepEqual(buildCaptureEvents(captures, null, 10), []);
});

test("Mission Insights tab URLs preserve run context and restore valid tab selection", () => {
  const query = missionInsightsTabSearch("runId=run-7&ref=origin", "media-files");
  assert.equal(parseMissionInsightsReportTab(`?${query}`), "media-files");
  assert.equal(new URLSearchParams(query).get("runId"), "run-7");
  assert.equal(new URLSearchParams(query).get("ref"), "origin");
  assert.equal(parseMissionInsightsReportTab("?reportTab=unknown"), "overview");
  assert.equal(
    missionReportHref({ pathname: "/missions/7", search: "", hash: "#files" }, query),
    `/missions/7?${query}#files`,
  );
});
