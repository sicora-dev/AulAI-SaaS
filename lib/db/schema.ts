import {
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  boolean,
  integer,
  numeric,
  jsonb,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ─── Enums ──────────────────────────────────────────────────────────────────
export const roleEnum = pgEnum("role", ["admin", "teacher", "student"]);
export const classMemberRoleEnum = pgEnum("class_member_role", ["teacher", "student"]);
export const fileTypeEnum = pgEnum("file_type", ["pdf", "docx", "txt", "md"]);
export const processingStatusEnum = pgEnum("processing_status", [
  "pending",
  "processing",
  "ready",
  "error",
]);
export const messageRoleEnum = pgEnum("message_role", ["user", "assistant"]);
export const taskStatusEnum = pgEnum("task_status", ["draft", "published", "closed"]);
export const insightTypeEnum = pgEnum("insight_type", [
  "frequent_doubt",
  "task_recommendation",
  "engagement_alert",
]);
export const insightStatusEnum = pgEnum("insight_status", [
  "new",
  "seen",
  "dismissed",
  "acted_on",
]);

// ─── Organizations ───────────────────────────────────────────────────────────
export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Profiles ────────────────────────────────────────────────────────────────
// profiles.id = Supabase auth.users.id (same UUID, set on user creation)
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(), // Supabase Auth user ID (no defaultRandom — always specified)
  email: text("email").unique().notNull(),
  organizationId: uuid("organization_id").references(() => organizations.id),
  role: roleEnum("role").notNull().default("student"),
  fullName: text("full_name"),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Subjects ────────────────────────────────────────────────────────────────
export const subjects = pgTable("subjects", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  color: text("color"), // hex color string for UI accent
  createdBy: uuid("created_by").references(() => profiles.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Classes ─────────────────────────────────────────────────────────────────
export const classes = pgTable("classes", {
  id: uuid("id").defaultRandom().primaryKey(),
  subjectId: uuid("subject_id")
    .notNull()
    .references(() => subjects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  academicYear: text("academic_year").notNull(),
  maxStudents: integer("max_students").default(30).notNull(),
  imageUrl: text("image_url"),
  coverPattern: integer("cover_pattern").default(1), // 1-4 for CSS gradient patterns
  archived: boolean("archived").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Class Members ───────────────────────────────────────────────────────────
export const classMembers = pgTable(
  "class_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    role: classMemberRoleEnum("role").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("class_members_class_user_idx").on(t.classId, t.userId)]
);

// ─── Documents ───────────────────────────────────────────────────────────────
export const documents = pgTable("documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  uploadedBy: uuid("uploaded_by").references(() => profiles.id),
  title: text("title").notNull(),
  blobPath: text("blob_path").notNull(),
  fileType: fileTypeEnum("file_type").notNull(),
  processingStatus: processingStatusEnum("processing_status")
    .notNull()
    .default("pending"),
  errorMessage: text("error_message"),
  chunksCount: integer("chunks_count").default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Document-Class Assignments (M:N) ────────────────────────────────────────
export const documentClassAssignments = pgTable(
  "document_class_assignments",
  {
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.documentId, t.classId] })]
);

// ─── Tasks ───────────────────────────────────────────────────────────────────
export const tasks = pgTable("tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  createdBy: uuid("created_by").references(() => profiles.id),
  title: text("title").notNull(),
  description: text("description"),
  dueDate: timestamp("due_date", { withTimezone: true }),
  points: integer("points").default(100).notNull(),
  status: taskStatusEnum("status").notNull().default("published"),
  aiGenerated: boolean("ai_generated").default(false).notNull(),
  sourceInsightId: uuid("source_insight_id"), // FK added after insights table
  attachmentBlobPath: text("attachment_blob_path"),
  attachmentFileName: text("attachment_file_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Task-Class Assignments (M:N) ─────────────────────────────────────────────
export const taskClassAssignments = pgTable(
  "task_class_assignments",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.classId] })]
);

// ─── Task Submissions ────────────────────────────────────────────────────────
export const taskSubmissions = pgTable("task_submissions", {
  id: uuid("id").defaultRandom().primaryKey(),
  taskId: uuid("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  studentId: uuid("student_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  content: text("content"),
  blobPath: text("blob_path"),
  blobFileName: text("blob_file_name"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
  grade: numeric("grade", { precision: 5, scale: 2 }),
  feedback: text("feedback"),
});

// ─── Publications ────────────────────────────────────────────────────────────
export const publications = pgTable("publications", {
  id: uuid("id").defaultRandom().primaryKey(),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  pinned: boolean("pinned").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const publicationClassAssignments = pgTable(
  "publication_class_assignments",
  {
    publicationId: uuid("publication_id")
      .notNull()
      .references(() => publications.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.publicationId, t.classId] })]
);

// ─── Conversations ────────────────────────────────────────────────────────────
export const conversations = pgTable("conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  studentId: uuid("student_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("Nueva conversación"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Messages ─────────────────────────────────────────────────────────────────
export const messages = pgTable("messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  role: messageRoleEnum("role").notNull(),
  content: text("content").notNull(),
  citedChunkIds: text("cited_chunk_ids").array().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Insights ─────────────────────────────────────────────────────────────────
export const insights = pgTable("insights", {
  id: uuid("id").defaultRandom().primaryKey(),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  type: insightTypeEnum("type").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  evidence: jsonb("evidence"),
  status: insightStatusEnum("status").notNull().default("new"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Invitations ─────────────────────────────────────────────────────────────
export const invitations = pgTable("invitations", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").unique().notNull(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  role: classMemberRoleEnum("role").notNull(),
  classId: uuid("class_id").references(() => classes.id),
  createdBy: uuid("created_by").references(() => profiles.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  usedBy: uuid("used_by").references(() => profiles.id),
  maxUses: integer("max_uses").default(1).notNull(),
  useCount: integer("use_count").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Assistant Settings (per class) ─────────────────────────────────────────
export const classAiSettings = pgTable("class_ai_settings", {
  classId: uuid("class_id")
    .primaryKey()
    .references(() => classes.id, { onDelete: "cascade" }),
  config: jsonb("config").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Analytics Events ────────────────────────────────────────────────────────
export const analyticsEvents = pgTable("analytics_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(), // tutor_message | study_mode_generation
  mode: text("mode").notNull(), // tutor | guided_study | practice | quiz | flashcards | summary
  promptChars: integer("prompt_chars").default(0).notNull(),
  outputItems: integer("output_items").default(0).notNull(),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Notifications ───────────────────────────────────────────────────────────
export const notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body"),
  link: text("link"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Exams ───────────────────────────────────────────────────────────────────
export const exams = pgTable("exams", {
  id: uuid("id").defaultRandom().primaryKey(),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  weightPercent: numeric("weight_percent", { precision: 5, scale: 2 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const examGrades = pgTable(
  "exam_grades",
  {
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    grade: numeric("grade", { precision: 5, scale: 2 }),
    gradedBy: uuid("graded_by").references(() => profiles.id, { onDelete: "set null" }),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.examId, t.studentId] })]
);

// ─── Organization Live Chat (broadcast room) ────────────────────────────────
export const organizationChatMessages = pgTable("organization_chat_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  senderId: uuid("sender_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Direct Messages (Organization-wide) ─────────────────────────────────────
export const directConversations = pgTable(
  "direct_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userAId: uuid("user_a_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    userBId: uuid("user_b_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("direct_conversations_org_pair_idx").on(t.organizationId, t.userAId, t.userBId)]
);

export const directMessages = pgTable("direct_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => directConversations.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  senderId: uuid("sender_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Relations ───────────────────────────────────────────────────────────────
export const organizationsRelations = relations(organizations, ({ many }) => ({
  profiles: many(profiles),
  subjects: many(subjects),
  documents: many(documents),
  directConversations: many(directConversations),
  directMessages: many(directMessages),
  organizationChatMessages: many(organizationChatMessages),
}));

export const profilesRelations = relations(profiles, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [profiles.organizationId],
    references: [organizations.id],
  }),
  classMembers: many(classMembers),
  conversations: many(conversations),
  taskSubmissions: many(taskSubmissions),
  directMessagesSent: many(directMessages),
  organizationChatMessagesSent: many(organizationChatMessages),
}));

export const subjectsRelations = relations(subjects, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [subjects.organizationId],
    references: [organizations.id],
  }),
  classes: many(classes),
}));

export const classesRelations = relations(classes, ({ one, many }) => ({
  subject: one(subjects, {
    fields: [classes.subjectId],
    references: [subjects.id],
  }),
  members: many(classMembers),
  documentAssignments: many(documentClassAssignments),
  taskAssignments: many(taskClassAssignments),
  publicationAssignments: many(publicationClassAssignments),
  exams: many(exams),
  conversations: many(conversations),
  insights: many(insights),
  aiSettings: one(classAiSettings, {
    fields: [classes.id],
    references: [classAiSettings.classId],
  }),
}));

export const classMembersRelations = relations(classMembers, ({ one }) => ({
  class: one(classes, { fields: [classMembers.classId], references: [classes.id] }),
  user: one(profiles, { fields: [classMembers.userId], references: [profiles.id] }),
}));

export const documentsRelations = relations(documents, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [documents.organizationId],
    references: [organizations.id],
  }),
  uploader: one(profiles, {
    fields: [documents.uploadedBy],
    references: [profiles.id],
  }),
  classAssignments: many(documentClassAssignments),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  student: one(profiles, { fields: [conversations.studentId], references: [profiles.id] }),
  class: one(classes, { fields: [conversations.classId], references: [classes.id] }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));

export const insightsRelations = relations(insights, ({ one }) => ({
  class: one(classes, { fields: [insights.classId], references: [classes.id] }),
}));

export const publicationsRelations = relations(publications, ({ one, many }) => ({
  creator: one(profiles, { fields: [publications.createdBy], references: [profiles.id] }),
  classAssignments: many(publicationClassAssignments),
}));

export const examsRelations = relations(exams, ({ one, many }) => ({
  class: one(classes, { fields: [exams.classId], references: [classes.id] }),
  creator: one(profiles, { fields: [exams.createdBy], references: [profiles.id] }),
  grades: many(examGrades),
}));

export const examGradesRelations = relations(examGrades, ({ one }) => ({
  exam: one(exams, { fields: [examGrades.examId], references: [exams.id] }),
  student: one(profiles, { fields: [examGrades.studentId], references: [profiles.id] }),
  grader: one(profiles, { fields: [examGrades.gradedBy], references: [profiles.id] }),
}));

export const organizationChatMessagesRelations = relations(organizationChatMessages, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationChatMessages.organizationId],
    references: [organizations.id],
  }),
  sender: one(profiles, {
    fields: [organizationChatMessages.senderId],
    references: [profiles.id],
  }),
}));

export const directConversationsRelations = relations(directConversations, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [directConversations.organizationId],
    references: [organizations.id],
  }),
  userA: one(profiles, {
    fields: [directConversations.userAId],
    references: [profiles.id],
    relationName: "direct_conversations_user_a",
  }),
  userB: one(profiles, {
    fields: [directConversations.userBId],
    references: [profiles.id],
    relationName: "direct_conversations_user_b",
  }),
  messages: many(directMessages),
}));

export const directMessagesRelations = relations(directMessages, ({ one }) => ({
  organization: one(organizations, {
    fields: [directMessages.organizationId],
    references: [organizations.id],
  }),
  conversation: one(directConversations, {
    fields: [directMessages.conversationId],
    references: [directConversations.id],
  }),
  sender: one(profiles, {
    fields: [directMessages.senderId],
    references: [profiles.id],
  }),
}));

// Export alias used in AppLayout
export { classMembers as classMembersTable };
