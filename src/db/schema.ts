import { pgTable, uuid, text, timestamp, boolean, integer, uniqueIndex, index } from "drizzle-orm/pg-core";

export const feedback = pgTable(
  "feedback",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // AES-256-GCM encrypted sender name: iv:authTag:ciphertext (all base64)
    senderEncrypted: text("sender_encrypted").notNull(),
    recipient: text("recipient").notNull(),
    content: text("content").notNull(),
    // pending | approved | hidden
    status: text("status").notNull().default("approved"),
    reported: boolean("reported").notNull().default(false),
    reportCount: integer("report_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("feedback_created_idx").on(t.createdAt),
    index("feedback_recipient_idx").on(t.recipient),
    index("feedback_status_idx").on(t.status),
  ]
);

export const reactions = pgTable(
  "reactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    feedbackId: uuid("feedback_id")
      .notNull()
      .references(() => feedback.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    count: integer("count").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reactions_feedback_emoji_unique").on(t.feedbackId, t.emoji)]
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rateLimits = pgTable(
  "rate_limits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // SHA-256 hash of IP — raw IP is never stored alongside feedback
    ipHash: text("ip_hash").notNull(),
    kind: text("kind").notNull(), // feedback | login | reaction | report
    count: integer("count").notNull().default(0),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("rate_limits_ip_kind_unique").on(t.ipHash, t.kind)]
);

export type Feedback = typeof feedback.$inferSelect;
export type Reaction = typeof reactions.$inferSelect;
export type Setting = typeof settings.$inferSelect;
