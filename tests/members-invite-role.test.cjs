const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const members = require("../src/features/library/workspace/workspace-members.ts");

function installStorage(t) {
  const values = new Map();
  const prior = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    },
  });
  t.after(() => (prior ? Object.defineProperty(globalThis, "window", prior) : delete globalThis.window));
  return values;
}

test("member invites default to Member and preserve the explicitly selected role", (t) => {
  installStorage(t);
  const owner = {
    id: "owner",
    name: "Owner",
    email: "owner@example.test",
    role: "Owner",
    status: "Active",
    joinedAt: null,
    isCurrentUser: true,
  };
  const invite = {
    id: "invite",
    name: "Invite",
    email: "invite@example.test",
    role: "Member",
    status: "Pending",
    joinedAt: null,
  };
  const defaultRole = members.addWorkspaceMember("ws-a", "Admin", [owner], invite);
  assert.equal(defaultRole.at(-1).role, "Member");
  const adminRole = members.addWorkspaceMember("ws-b", "Admin", [owner], { ...invite, id: "admin-invite" }, "Admin");
  assert.equal(adminRole.at(-1).role, "Admin");
});

test("invite dialog offers both roles, updates permission copy, resets on open and forwards role", () => {
  const dialogPath = path.join(__dirname, "../src/features/library/account/add-member-dialog.tsx");
  const pagePath = path.join(__dirname, "../src/features/library/account/members-settings-page.tsx");
  const dialog = fs.readFileSync(dialogPath, "utf8");
  const page = fs.readFileSync(pagePath, "utf8");
  assert.match(dialog, /value: "Admin"/);
  assert.match(dialog, /value: "Member"/);
  assert.doesNotMatch(dialog, /member-name/);
  assert.match(dialog, /aria-label="Email"[\s\S]*?placeholder="pilot@company\.com"/);
  assert.match(dialog, /disabled=\{!email\.trim\(\)\}/);
  assert.match(
    dialog,
    /Can view shared missions, worlds, and fleet resources in this workspace; cannot invite or remove members\./,
  );
  assert.match(dialog, /Full workspace access, including inviting\/removing members and changing member roles\./);
  assert.match(page, /setMemberRole\("Member"\)/);
  assert.match(page, /split\("@", 1\)[\s\S]*?split\(\/\[._-]\+\/\)[\s\S]*?charAt\(0\)\.toUpperCase\(\)/);
  assert.match(page, /name: displayNameFromEmail\(normalizedEmail\)/);
  assert.match(
    page,
    /addWorkspaceMember\(activeWorkspace\.id, activeWorkspace\.role, members, newMember, memberRole\)/,
  );
});
