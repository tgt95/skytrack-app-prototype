import type { AccountProfile } from "@/features/library/account/account-menu-state";
import type { WorkspaceDefinition } from "@/features/library/workspace/workspace-data";
import { STORAGE_KEYS, STORAGE_VERSIONS } from "@/shared/storage-keys";

export type WorkspaceMemberRole = "Owner" | "Admin" | "Member";
export type WorkspaceMemberStatus = "Active" | "Pending";

export type WorkspaceMember = {
  id: string;
  name: string;
  email: string;
  role: WorkspaceMemberRole;
  status: WorkspaceMemberStatus;
  joinedAt: string | null;
  isCurrentUser?: boolean;
};

type WorkspaceMemberRegistry = {
  version: number;
  membersByWorkspace: Record<string, WorkspaceMember[]>;
};

const SAMPLE_MEMBERS: Omit<WorkspaceMember, "isCurrentUser">[] = [
  {
    id: "member-sophie-bennett",
    name: "Sophie Bennett",
    email: "sophie.bennett@gmail.com",
    role: "Member",
    status: "Pending",
    joinedAt: "2026-11-19T10:18:00+07:00",
  },
  {
    id: "member-mateo-alvarez",
    name: "Mateo Alvarez",
    email: "mateo.alvarez@gmail.com",
    role: "Admin",
    status: "Active",
    joinedAt: "2026-11-03T15:42:00+07:00",
  },
  {
    id: "member-brayden-hayes",
    name: "Brayden Hayes",
    email: "brayden.hayes@gmail.com",
    role: "Admin",
    status: "Pending",
    joinedAt: "2026-10-05T14:32:00+07:00",
  },
  {
    id: "member-david-mercer",
    name: "David Mercer",
    email: "david.mercer@gmail.com",
    role: "Admin",
    status: "Pending",
    joinedAt: "2026-09-28T11:08:00+07:00",
  },
  {
    id: "member-ezra-sullivan",
    name: "Ezra Sullivan",
    email: "ezra.sullivan@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-09-21T16:45:00+07:00",
  },
  {
    id: "member-ivy-sinclair",
    name: "Ivy Sinclair",
    email: "ivy.sinclair@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-09-14T08:52:00+07:00",
  },
  {
    id: "member-aubrey-collins",
    name: "Aubrey Collins",
    email: "aubrey.collins@gmail.com",
    role: "Member",
    status: "Pending",
    joinedAt: "2026-08-30T13:24:00+07:00",
  },
  {
    id: "member-connor-reed",
    name: "Connor Reed",
    email: "connor.reed@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-08-18T10:17:00+07:00",
  },
  {
    id: "member-lucy-hartwell",
    name: "Lucy Hartwell",
    email: "lucy.hartwell@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-08-06T15:39:00+07:00",
  },
  {
    id: "member-hunter-brooks",
    name: "Hunter Brooks",
    email: "hunter.brooks@gmail.com",
    role: "Admin",
    status: "Active",
    joinedAt: "2026-07-22T09:46:00+07:00",
  },
  {
    id: "member-austin-parker",
    name: "Austin Parker",
    email: "austin.parker@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-07-09T12:03:00+07:00",
  },
  {
    id: "member-mia-chen",
    name: "Mia Chen",
    email: "mia.chen@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-06-18T10:24:00+07:00",
  },
  {
    id: "member-omar-patel",
    name: "Omar Patel",
    email: "omar.patel@gmail.com",
    role: "Member",
    status: "Pending",
    joinedAt: "2026-06-10T13:46:00+07:00",
  },
  {
    id: "member-grace-kim",
    name: "Grace Kim",
    email: "grace.kim@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-05-24T11:18:00+07:00",
  },
  {
    id: "member-noah-brooks",
    name: "Noah Brooks",
    email: "noah.brooks@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-05-02T09:40:00+07:00",
  },
  {
    id: "member-hannah-wilson",
    name: "Hannah Wilson",
    email: "hannah.wilson@gmail.com",
    role: "Member",
    status: "Active",
    joinedAt: "2026-04-16T12:07:00+07:00",
  },
  {
    id: "member-ethan-walker",
    name: "Ethan Walker",
    email: "ethan.walker@gmail.com",
    role: "Member",
    status: "Pending",
    joinedAt: "2026-03-29T09:26:00+07:00",
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isWorkspaceMember(value: unknown): value is WorkspaceMember {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.email === "string" &&
    (value.role === "Owner" || value.role === "Admin" || value.role === "Member") &&
    (value.status === "Active" || value.status === "Pending") &&
    (value.joinedAt === null || typeof value.joinedAt === "string") &&
    (value.isCurrentUser === undefined || typeof value.isCurrentUser === "boolean")
  );
}

function readRegistry(): WorkspaceMemberRegistry {
  try {
    const serialized = window.localStorage.getItem(STORAGE_KEYS.workspaceMembers);
    if (!serialized) return { version: STORAGE_VERSIONS.workspaceMembers, membersByWorkspace: {} };

    const stored: unknown = JSON.parse(serialized);
    if (!isRecord(stored) || !isRecord(stored.membersByWorkspace)) {
      return { version: STORAGE_VERSIONS.workspaceMembers, membersByWorkspace: {} };
    }

    const membersByWorkspace = Object.fromEntries(
      Object.entries(stored.membersByWorkspace).map(([workspaceId, members]) => [
        workspaceId,
        Array.isArray(members) ? members.filter(isWorkspaceMember) : [],
      ]),
    );
    return { version: STORAGE_VERSIONS.workspaceMembers, membersByWorkspace };
  } catch {
    return { version: STORAGE_VERSIONS.workspaceMembers, membersByWorkspace: {} };
  }
}

function createDefaultMembers(
  profile: AccountProfile,
  workspaceRole: WorkspaceDefinition["role"],
  ownerEmail?: string,
): WorkspaceMember[] {
  const currentUserIsOwner = !ownerEmail || ownerEmail.toLocaleLowerCase() === profile.email.toLocaleLowerCase();
  const sampleMembers = SAMPLE_MEMBERS.map((member) =>
    member.email.toLocaleLowerCase() === ownerEmail?.toLocaleLowerCase()
      ? { ...member, role: "Owner" as const }
      : member,
  );
  return [
    {
      id: "current-user",
      name: profile.name,
      email: profile.email,
      role: workspaceRole === "Admin" && currentUserIsOwner ? "Owner" : workspaceRole,
      status: "Active",
      joinedAt: "2026-10-07T09:15:00+07:00",
      isCurrentUser: true,
    },
    ...sampleMembers,
  ];
}

export function readWorkspaceMembers(
  workspaceId: string,
  profile: AccountProfile,
  workspaceRole: WorkspaceDefinition["role"],
  ownerEmail?: string,
): WorkspaceMember[] {
  const storedMembers = readRegistry().membersByWorkspace[workspaceId];
  const members = storedMembers ? [...storedMembers] : createDefaultMembers(profile, workspaceRole, ownerEmail);
  return members.map((member) =>
    member.isCurrentUser ? { ...member, name: profile.name, email: profile.email } : member,
  );
}

function requireWorkspaceAdmin(actorRole: WorkspaceDefinition["role"]): void {
  if (actorRole !== "Admin") throw new Error("Only workspace admins can manage members.");
}

function commitWorkspaceMembers(
  workspaceId: string,
  actorRole: WorkspaceDefinition["role"],
  currentMembers: WorkspaceMember[],
  nextMembers: WorkspaceMember[],
): WorkspaceMember[] {
  requireWorkspaceAdmin(actorRole);
  const protectedMembers = currentMembers.filter((member) => member.isCurrentUser || member.role === "Owner");
  for (const protectedMember of protectedMembers) {
    const next = nextMembers.find((member) => member.id === protectedMember.id);
    if (!next || next.role !== protectedMember.role)
      throw new Error("The workspace owner cannot be removed or reassigned.");
  }

  const registry = readRegistry();
  registry.membersByWorkspace[workspaceId] = nextMembers;
  try {
    window.localStorage.setItem(STORAGE_KEYS.workspaceMembers, JSON.stringify(registry));
  } catch {
    throw new Error("Member changes could not be saved. Check browser storage and try again.");
  }
  return [...nextMembers];
}

export function addWorkspaceMember(
  workspaceId: string,
  actorRole: WorkspaceDefinition["role"],
  currentMembers: WorkspaceMember[],
  member: WorkspaceMember,
  role: Exclude<WorkspaceMemberRole, "Owner"> = "Member",
): WorkspaceMember[] {
  requireWorkspaceAdmin(actorRole);
  const normalizedEmail = member.email.trim().toLocaleLowerCase();
  if (currentMembers.some((existing) => existing.email.toLocaleLowerCase() === normalizedEmail)) {
    throw new Error("This email is already a workspace member.");
  }
  return commitWorkspaceMembers(workspaceId, actorRole, currentMembers, [...currentMembers, { ...member, role }]);
}

export function updateWorkspaceMemberRole(
  workspaceId: string,
  actorRole: WorkspaceDefinition["role"],
  currentMembers: WorkspaceMember[],
  memberId: string,
  role: Exclude<WorkspaceMemberRole, "Owner">,
): WorkspaceMember[] {
  requireWorkspaceAdmin(actorRole);
  const target = currentMembers.find((member) => member.id === memberId);
  if (!target) throw new Error("This member is no longer available.");
  if (target.isCurrentUser || target.role === "Owner") throw new Error("The workspace owner cannot be reassigned.");
  return commitWorkspaceMembers(
    workspaceId,
    actorRole,
    currentMembers,
    currentMembers.map((member) => (member.id === memberId ? { ...member, role } : member)),
  );
}

export function removeWorkspaceMember(
  workspaceId: string,
  actorRole: WorkspaceDefinition["role"],
  currentMembers: WorkspaceMember[],
  memberId: string,
): WorkspaceMember[] {
  requireWorkspaceAdmin(actorRole);
  const target = currentMembers.find((member) => member.id === memberId);
  if (!target) throw new Error("This member is no longer available.");
  if (target.isCurrentUser || target.role === "Owner") throw new Error("The workspace owner cannot be removed.");
  return commitWorkspaceMembers(
    workspaceId,
    actorRole,
    currentMembers,
    currentMembers.filter((member) => member.id !== memberId),
  );
}
