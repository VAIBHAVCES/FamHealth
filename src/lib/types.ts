export type Role = "owner" | "member" | "viewer";

export type Me = {
  user: { id: string; email: string; name: string | null; avatarUrl: string | null; hasUploadedAvatar: boolean; hasPassword: boolean };
  families: { id: string; name: string; role: Role }[];
  /** The signed-in user's own health profile, shown in every family they belong to. */
  selfMemberId: string | null;
};

export type Dashboard = {
  families: { id: string; name: string; role: Role; members: { id: string; name: string; userId: string | null }[] }[];
  self: Member | null;
};

export type Member = {
  id: string;
  familyId: string;
  userId: string | null;
  name: string;
  dob: string | null;
  sex: string | null;
  attrs: Record<string, unknown>;
  /** Whether the signed-in user may add or change this person's records. */
  canEdit?: boolean;
  isOwner?: boolean;
  /** Set when this person's profile lives in another family and is shared into this one. */
  sharedFrom?: string | null;
};

export type JsonSchema = {
  type?: string;
  title?: string;
  enum?: string[];
  format?: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  required?: string[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
};

export type EventType = {
  key: string;
  version: number;
  label: string;
  schema: JsonSchema;
  ui: { color?: string; icon?: string; fields?: string[]; titleTemplate?: string };
};

export type DocSummary = { id: string; title: string | null; originalFilename: string; mime: string; kind: string };

export type HealthEvent = {
  id: string;
  memberId: string;
  familyId: string;
  typeKey: string;
  occurredAt: string;
  title: string | null;
  notes: string | null;
  data: Record<string, unknown>;
  status: "draft" | "confirmed";
  documents: DocSummary[];
};

export type Doc = {
  id: string;
  memberId: string;
  kind: string;
  title: string | null;
  originalFilename: string;
  mime: string;
  sizeBytes: number;
  documentDate: string;
  createdAt: string;
};

export type Summary = {
  member: Member;
  lastVisit: HealthEvent | null;
  nextFollowUp: { id: string; title: string; on: string } | null;
  lastSugar: { value: number; unit: string; context: string | null; observedAt: string } | null;
  spendThisMonth: number;
  documentCount: number;
};
