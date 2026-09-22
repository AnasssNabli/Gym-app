import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, serial, date, timestamp, numeric, pgEnum, boolean, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const userRoleEnum = pgEnum("user_role", ["admin", "agent"]);
export const memberStatusEnum = pgEnum("member_status", ["active", "inactive"]);
export const genderEnum = pgEnum("gender", ["male", "female"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["active", "expired", "cancelled", "paused"]);
export const paymentMethodEnum = pgEnum("payment_method", ["cash", "card", "transfer", "check"]);
export const expenseCategoryEnum = pgEnum("expense_category", ["rent", "salary", "electricity", "equipment", "maintenance", "cleaning", "transport", "plumbing", "technician", "supplies", "wifi", "other"]);
export const accessStatusEnum = pgEnum("access_status", ["granted", "denied"]);
export const closureStatusEnum = pgEnum("closure_status", ["pending", "closed"]);

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  displayName: text("display_name"),
  role: userRoleEnum("role").notNull().default("admin"),
  permissions: text("permissions").array(),
  clubId: varchar("club_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const clubs = pgTable("clubs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
});

export const members = pgTable("members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  memberNumber: serial("member_number"),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  cin: text("cin"),
  birthDate: text("birth_date"),
  gender: genderEnum("gender"),
  registrationDate: text("registration_date").notNull(),
  status: memberStatusEnum("status").notNull().default("inactive"),
  accessCode: text("access_code").notNull(),
  address: text("address"),
  photo: text("photo"),
  notes: text("notes"),
  balance: numeric("balance", { precision: 10, scale: 2 }).default("0"),
  waSentCount: integer("wa_sent_count").default(0),
  isBeginner: boolean("is_beginner").default(false),
  referredById: varchar("referred_by_id"),
  referralRewardApplied: boolean("referral_reward_applied").default(false),
}, (t) => ({
  clubIdx: index("members_club_id_idx").on(t.clubId),
  accessCodeIdx: index("members_access_code_idx").on(t.clubId, t.accessCode),
}));

export const subscriptions = pgTable("subscriptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  packId: varchar("pack_id"),
  type: text("type").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
  paidAmount: numeric("paid_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  status: subscriptionStatusEnum("status").notNull().default("active"),
  isRenewal: boolean("is_renewal").default(false),
  isTrialSession: boolean("is_trial_session").default(false),
  createdAt: text("created_at"),
}, (t) => ({
  clubIdx: index("subscriptions_club_id_idx").on(t.clubId),
  memberIdx: index("subscriptions_member_id_idx").on(t.memberId),
  endDateIdx: index("subscriptions_end_date_idx").on(t.clubId, t.endDate),
}));

export const payments = pgTable("payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  subscriptionId: varchar("subscription_id").notNull().references(() => subscriptions.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  method: paymentMethodEnum("method").notNull(),
  reference: text("reference"),
  comment: text("comment"),
  date: text("date").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => ({
  clubIdx: index("payments_club_id_idx").on(t.clubId),
  memberIdx: index("payments_member_id_idx").on(t.memberId),
  dateIdx: index("payments_date_idx").on(t.clubId, t.date),
}));

export const expenses = pgTable("expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  title: text("title").notNull(),
  category: expenseCategoryEnum("category").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  date: text("date").notNull(),
  description: text("description"),
}, (t) => ({
  clubIdx: index("expenses_club_id_idx").on(t.clubId),
  dateIdx: index("expenses_date_idx").on(t.clubId, t.date),
}));

export const packs = pgTable("packs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  name: text("name").notNull(),
  durationDays: integer("duration_days").notNull(),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
}, (t) => ({
  clubIdx: index("packs_club_id_idx").on(t.clubId),
}));

export const accessLogs = pgTable("access_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  memberId: varchar("member_id").references(() => members.id),
  accessCode: text("access_code").notNull(),
  accessTime: timestamp("access_time").notNull().defaultNow(),
  status: accessStatusEnum("status").notNull(),
}, (t) => ({
  clubIdx: index("access_logs_club_id_idx").on(t.clubId),
  memberIdx: index("access_logs_member_id_idx").on(t.memberId),
  timeIdx: index("access_logs_time_idx").on(t.clubId, t.accessTime),
}));

export const dailyClosures = pgTable("daily_closures", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  date: text("date").notNull(),
  dateEnd: text("date_end"),
  totalIncome: numeric("total_income", { precision: 10, scale: 2 }).notNull().default("0"),
  totalExpenses: numeric("total_expenses", { precision: 10, scale: 2 }).notNull().default("0"),
  totalTrialSessions: numeric("total_trial_sessions", { precision: 10, scale: 2 }).notNull().default("0"),
  netAmount: numeric("net_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  transferMethod: text("transfer_method"),
  transferReference: text("transfer_reference"),
  notes: text("notes"),
  closedBy: varchar("closed_by").references(() => users.id),
  status: closureStatusEnum("status").notNull().default("pending"),
  closedAt: timestamp("closed_at"),
});

export const hikDevices = pgTable("hik_devices", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  name: text("name").notNull(),
  ip: text("ip").notNull(),
  port: integer("port").default(80),
  username: text("username").notNull().default("admin"),
  password: text("password").notNull(),
  isActive: boolean("is_active").default(true),
  role: varchar("role", { length: 20 }).default("entrance"),
  doorNo: integer("door_no").default(1),
});

export const fixedExpenses = pgTable("fixed_expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  title: text("title").notNull(),
  category: expenseCategoryEnum("category").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
});

export const AVAILABLE_PERMISSIONS = [
  "dashboard",
  "clubs",
  "members",
  "subscriptions",
  "payments",
  "credits",
  "expenses",
  "agents",
  "closures",
] as const;

export const insertUserSchema = createInsertSchema(users).pick({ username: true, password: true }).extend({
  displayName: z.string().optional(),
  role: z.enum(["admin", "agent"]).optional(),
  permissions: z.array(z.string()).optional(),
  clubId: z.string().optional().nullable(),
});
export const insertClubSchema = createInsertSchema(clubs).omit({ id: true });
export const insertMemberSchema = createInsertSchema(members).omit({ id: true }).extend({
  referralCode: z.string().optional(),
});
export const insertSubscriptionSchema = createInsertSchema(subscriptions).omit({ id: true });
export const insertPaymentSchema = createInsertSchema(payments).omit({ id: true });
export const insertExpenseSchema = createInsertSchema(expenses).omit({ id: true });
export const insertPackSchema = createInsertSchema(packs).omit({ id: true });
export const insertDailyClosureSchema = createInsertSchema(dailyClosures).omit({ id: true });
export const insertFixedExpenseSchema = createInsertSchema(fixedExpenses).omit({ id: true });
export const insertHikDeviceSchema = createInsertSchema(hikDevices).omit({ id: true });

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertClub = z.infer<typeof insertClubSchema>;
export type Club = typeof clubs.$inferSelect;
export type InsertMember = z.infer<typeof insertMemberSchema>;
export type Member = typeof members.$inferSelect;
export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type Subscription = typeof subscriptions.$inferSelect;
export type InsertPayment = z.infer<typeof insertPaymentSchema>;
export type Payment = typeof payments.$inferSelect;
export type InsertExpense = z.infer<typeof insertExpenseSchema>;
export type Expense = typeof expenses.$inferSelect;
export type AccessLog = typeof accessLogs.$inferSelect;
export type InsertPack = z.infer<typeof insertPackSchema>;
export type Pack = typeof packs.$inferSelect;
export type InsertDailyClosure = z.infer<typeof insertDailyClosureSchema>;
export type DailyClosure = typeof dailyClosures.$inferSelect;
export type InsertFixedExpense = z.infer<typeof insertFixedExpenseSchema>;
export type FixedExpense = typeof fixedExpenses.$inferSelect;
export type InsertHikDevice = z.infer<typeof insertHikDeviceSchema>;
export type HikDevice = typeof hikDevices.$inferSelect;
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, serial, date, timestamp, numeric, pgEnum, boolean, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const userRoleEnum = pgEnum("user_role", ["admin", "agent"]);
export const memberStatusEnum = pgEnum("member_status", ["active", "inactive"]);
export const genderEnum = pgEnum("gender", ["male", "female"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["active", "expired", "cancelled", "paused"]);
export const paymentMethodEnum = pgEnum("payment_method", ["cash", "card", "transfer", "check"]);
export const expenseCategoryEnum = pgEnum("expense_category", ["rent", "salary", "electricity", "equipment", "maintenance", "cleaning", "transport", "plumbing", "technician", "supplies", "wifi", "other"]);
export const accessStatusEnum = pgEnum("access_status", ["granted", "denied"]);
export const closureStatusEnum = pgEnum("closure_status", ["pending", "closed"]);

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  displayName: text("display_name"),
  role: userRoleEnum("role").notNull().default("admin"),
  permissions: text("permissions").array(),
  clubId: varchar("club_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const clubs = pgTable("clubs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
});

export const members = pgTable("members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  memberNumber: serial("member_number"),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  cin: text("cin"),
  birthDate: text("birth_date"),
  gender: genderEnum("gender"),
  registrationDate: text("registration_date").notNull(),
  status: memberStatusEnum("status").notNull().default("inactive"),
  accessCode: text("access_code").notNull(),
  address: text("address"),
  photo: text("photo"),
  notes: text("notes"),
  balance: numeric("balance", { precision: 10, scale: 2 }).default("0"),
  waSentCount: integer("wa_sent_count").default(0),
  isBeginner: boolean("is_beginner").default(false),
  referredById: varchar("referred_by_id"),
  referralRewardApplied: boolean("referral_reward_applied").default(false),
}, (t) => ({
  clubIdx: index("members_club_id_idx").on(t.clubId),
  accessCodeIdx: index("members_access_code_idx").on(t.clubId, t.accessCode),
}));

export const subscriptions = pgTable("subscriptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  packId: varchar("pack_id"),
  type: text("type").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
  paidAmount: numeric("paid_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  status: subscriptionStatusEnum("status").notNull().default("active"),
  isRenewal: boolean("is_renewal").default(false),
  isTrialSession: boolean("is_trial_session").default(false),
  createdAt: text("created_at"),
}, (t) => ({
  clubIdx: index("subscriptions_club_id_idx").on(t.clubId),
  memberIdx: index("subscriptions_member_id_idx").on(t.memberId),
  endDateIdx: index("subscriptions_end_date_idx").on(t.clubId, t.endDate),
}));

export const payments = pgTable("payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  subscriptionId: varchar("subscription_id").notNull().references(() => subscriptions.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  method: paymentMethodEnum("method").notNull(),
  reference: text("reference"),
  comment: text("comment"),
  date: text("date").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => ({
  clubIdx: index("payments_club_id_idx").on(t.clubId),
  memberIdx: index("payments_member_id_idx").on(t.memberId),
  dateIdx: index("payments_date_idx").on(t.clubId, t.date),
}));

export const expenses = pgTable("expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  title: text("title").notNull(),
  category: expenseCategoryEnum("category").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  date: text("date").notNull(),
  description: text("description"),
}, (t) => ({
  clubIdx: index("expenses_club_id_idx").on(t.clubId),
  dateIdx: index("expenses_date_idx").on(t.clubId, t.date),
}));

export const packs = pgTable("packs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  name: text("name").notNull(),
  durationDays: integer("duration_days").notNull(),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
}, (t) => ({
  clubIdx: index("packs_club_id_idx").on(t.clubId),
}));

export const accessLogs = pgTable("access_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  memberId: varchar("member_id").references(() => members.id),
  accessCode: text("access_code").notNull(),
  accessTime: timestamp("access_time").notNull().defaultNow(),
  status: accessStatusEnum("status").notNull(),
}, (t) => ({
  clubIdx: index("access_logs_club_id_idx").on(t.clubId),
  memberIdx: index("access_logs_member_id_idx").on(t.memberId),
  timeIdx: index("access_logs_time_idx").on(t.clubId, t.accessTime),
}));

export const dailyClosures = pgTable("daily_closures", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  date: text("date").notNull(),
  dateEnd: text("date_end"),
  totalIncome: numeric("total_income", { precision: 10, scale: 2 }).notNull().default("0"),
  totalExpenses: numeric("total_expenses", { precision: 10, scale: 2 }).notNull().default("0"),
  totalTrialSessions: numeric("total_trial_sessions", { precision: 10, scale: 2 }).notNull().default("0"),
  netAmount: numeric("net_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  transferMethod: text("transfer_method"),
  transferReference: text("transfer_reference"),
  notes: text("notes"),
  closedBy: varchar("closed_by").references(() => users.id),
  status: closureStatusEnum("status").notNull().default("pending"),
  closedAt: timestamp("closed_at"),
});

export const hikDevices = pgTable("hik_devices", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  name: text("name").notNull(),
  ip: text("ip").notNull(),
  port: integer("port").default(80),
  username: text("username").notNull().default("admin"),
  password: text("password").notNull(),
  isActive: boolean("is_active").default(true),
  role: varchar("role", { length: 20 }).default("entrance"),
  doorNo: integer("door_no").default(1),
});

export const fixedExpenses = pgTable("fixed_expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  title: text("title").notNull(),
  category: expenseCategoryEnum("category").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
});

export const AVAILABLE_PERMISSIONS = [
  "dashboard",
  "clubs",
  "members",
  "subscriptions",
  "payments",
  "credits",
  "expenses",
  "agents",
  "closures",
] as const;

export const insertUserSchema = createInsertSchema(users).pick({ username: true, password: true }).extend({
  displayName: z.string().optional(),
  role: z.enum(["admin", "agent"]).optional(),
  permissions: z.array(z.string()).optional(),
  clubId: z.string().optional().nullable(),
});
export const insertClubSchema = createInsertSchema(clubs).omit({ id: true });
export const insertMemberSchema = createInsertSchema(members).omit({ id: true }).extend({
  referralCode: z.string().optional(),
});
export const insertSubscriptionSchema = createInsertSchema(subscriptions).omit({ id: true });
export const insertPaymentSchema = createInsertSchema(payments).omit({ id: true });
export const insertExpenseSchema = createInsertSchema(expenses).omit({ id: true });
export const insertPackSchema = createInsertSchema(packs).omit({ id: true });
export const insertDailyClosureSchema = createInsertSchema(dailyClosures).omit({ id: true });
export const insertFixedExpenseSchema = createInsertSchema(fixedExpenses).omit({ id: true });
export const insertHikDeviceSchema = createInsertSchema(hikDevices).omit({ id: true });

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertClub = z.infer<typeof insertClubSchema>;
export type Club = typeof clubs.$inferSelect;
export type InsertMember = z.infer<typeof insertMemberSchema>;
export type Member = typeof members.$inferSelect;
export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type Subscription = typeof subscriptions.$inferSelect;
export type InsertPayment = z.infer<typeof insertPaymentSchema>;
export type Payment = typeof payments.$inferSelect;
export type InsertExpense = z.infer<typeof insertExpenseSchema>;
export type Expense = typeof expenses.$inferSelect;
export type AccessLog = typeof accessLogs.$inferSelect;
export type InsertPack = z.infer<typeof insertPackSchema>;
export type Pack = typeof packs.$inferSelect;
export type InsertDailyClosure = z.infer<typeof insertDailyClosureSchema>;
export type DailyClosure = typeof dailyClosures.$inferSelect;
export type InsertFixedExpense = z.infer<typeof insertFixedExpenseSchema>;
export type FixedExpense = typeof fixedExpenses.$inferSelect;
export type InsertHikDevice = z.infer<typeof insertHikDeviceSchema>;
export type HikDevice = typeof hikDevices.$inferSelect;
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, serial, date, timestamp, numeric, pgEnum, boolean, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const userRoleEnum = pgEnum("user_role", ["admin", "agent"]);
export const memberStatusEnum = pgEnum("member_status", ["active", "inactive"]);
export const genderEnum = pgEnum("gender", ["male", "female"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["active", "expired", "cancelled", "paused"]);
export const paymentMethodEnum = pgEnum("payment_method", ["cash", "card", "transfer", "check"]);
export const expenseCategoryEnum = pgEnum("expense_category", ["rent", "salary", "electricity", "equipment", "maintenance", "cleaning", "transport", "plumbing", "technician", "supplies", "wifi", "other"]);
export const accessStatusEnum = pgEnum("access_status", ["granted", "denied"]);
export const closureStatusEnum = pgEnum("closure_status", ["pending", "closed"]);

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  displayName: text("display_name"),
  role: userRoleEnum("role").notNull().default("admin"),
  permissions: text("permissions").array(),
  clubId: varchar("club_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const clubs = pgTable("clubs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
});

export const members = pgTable("members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  memberNumber: serial("member_number"),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  cin: text("cin"),
  birthDate: text("birth_date"),
  gender: genderEnum("gender"),
  registrationDate: text("registration_date").notNull(),
  status: memberStatusEnum("status").notNull().default("inactive"),
  accessCode: text("access_code").notNull(),
  address: text("address"),
  photo: text("photo"),
  notes: text("notes"),
  balance: numeric("balance", { precision: 10, scale: 2 }).default("0"),
  waSentCount: integer("wa_sent_count").default(0),
  isBeginner: boolean("is_beginner").default(false),
  referredById: varchar("referred_by_id"),
  referralRewardApplied: boolean("referral_reward_applied").default(false),
}, (t) => ({
  clubIdx: index("members_club_id_idx").on(t.clubId),
  accessCodeIdx: index("members_access_code_idx").on(t.clubId, t.accessCode),
}));

export const subscriptions = pgTable("subscriptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  packId: varchar("pack_id"),
  type: text("type").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
  paidAmount: numeric("paid_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  status: subscriptionStatusEnum("status").notNull().default("active"),
  isRenewal: boolean("is_renewal").default(false),
  isTrialSession: boolean("is_trial_session").default(false),
  createdAt: text("created_at"),
}, (t) => ({
  clubIdx: index("subscriptions_club_id_idx").on(t.clubId),
  memberIdx: index("subscriptions_member_id_idx").on(t.memberId),
  endDateIdx: index("subscriptions_end_date_idx").on(t.clubId, t.endDate),
}));

export const payments = pgTable("payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  subscriptionId: varchar("subscription_id").notNull().references(() => subscriptions.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  method: paymentMethodEnum("method").notNull(),
  reference: text("reference"),
  comment: text("comment"),
  date: text("date").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => ({
  clubIdx: index("payments_club_id_idx").on(t.clubId),
  memberIdx: index("payments_member_id_idx").on(t.memberId),
  dateIdx: index("payments_date_idx").on(t.clubId, t.date),
}));

export const expenses = pgTable("expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  title: text("title").notNull(),
  category: expenseCategoryEnum("category").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  date: text("date").notNull(),
  description: text("description"),
}, (t) => ({
  clubIdx: index("expenses_club_id_idx").on(t.clubId),
  dateIdx: index("expenses_date_idx").on(t.clubId, t.date),
}));

export const packs = pgTable("packs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  name: text("name").notNull(),
  durationDays: integer("duration_days").notNull(),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
}, (t) => ({
  clubIdx: index("packs_club_id_idx").on(t.clubId),
}));

export const accessLogs = pgTable("access_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  memberId: varchar("member_id").references(() => members.id),
  accessCode: text("access_code").notNull(),
  accessTime: timestamp("access_time").notNull().defaultNow(),
  status: accessStatusEnum("status").notNull(),
}, (t) => ({
  clubIdx: index("access_logs_club_id_idx").on(t.clubId),
  memberIdx: index("access_logs_member_id_idx").on(t.memberId),
  timeIdx: index("access_logs_time_idx").on(t.clubId, t.accessTime),
}));

export const dailyClosures = pgTable("daily_closures", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  date: text("date").notNull(),
  dateEnd: text("date_end"),
  totalIncome: numeric("total_income", { precision: 10, scale: 2 }).notNull().default("0"),
  totalExpenses: numeric("total_expenses", { precision: 10, scale: 2 }).notNull().default("0"),
  totalTrialSessions: numeric("total_trial_sessions", { precision: 10, scale: 2 }).notNull().default("0"),
  netAmount: numeric("net_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  transferMethod: text("transfer_method"),
  transferReference: text("transfer_reference"),
  notes: text("notes"),
  closedBy: varchar("closed_by").references(() => users.id),
  status: closureStatusEnum("status").notNull().default("pending"),
  closedAt: timestamp("closed_at"),
});

export const hikDevices = pgTable("hik_devices", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  name: text("name").notNull(),
  ip: text("ip").notNull(),
  port: integer("port").default(80),
  username: text("username").notNull().default("admin"),
  password: text("password").notNull(),
  isActive: boolean("is_active").default(true),
  role: varchar("role", { length: 20 }).default("entrance"),
  doorNo: integer("door_no").default(1),
});

export const fixedExpenses = pgTable("fixed_expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  title: text("title").notNull(),
  category: expenseCategoryEnum("category").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
});

export const AVAILABLE_PERMISSIONS = [
  "dashboard",
  "clubs",
  "members",
  "subscriptions",
  "payments",
  "credits",
  "expenses",
  "agents",
  "closures",
] as const;

export const insertUserSchema = createInsertSchema(users).pick({ username: true, password: true }).extend({
  displayName: z.string().optional(),
  role: z.enum(["admin", "agent"]).optional(),
  permissions: z.array(z.string()).optional(),
  clubId: z.string().optional().nullable(),
});
export const insertClubSchema = createInsertSchema(clubs).omit({ id: true });
export const insertMemberSchema = createInsertSchema(members).omit({ id: true }).extend({
  referralCode: z.string().optional(),
});
export const insertSubscriptionSchema = createInsertSchema(subscriptions).omit({ id: true });
export const insertPaymentSchema = createInsertSchema(payments).omit({ id: true });
export const insertExpenseSchema = createInsertSchema(expenses).omit({ id: true });
export const insertPackSchema = createInsertSchema(packs).omit({ id: true });
export const insertDailyClosureSchema = createInsertSchema(dailyClosures).omit({ id: true });
export const insertFixedExpenseSchema = createInsertSchema(fixedExpenses).omit({ id: true });
export const insertHikDeviceSchema = createInsertSchema(hikDevices).omit({ id: true });

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertClub = z.infer<typeof insertClubSchema>;
export type Club = typeof clubs.$inferSelect;
export type InsertMember = z.infer<typeof insertMemberSchema>;
export type Member = typeof members.$inferSelect;
export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type Subscription = typeof subscriptions.$inferSelect;
export type InsertPayment = z.infer<typeof insertPaymentSchema>;
export type Payment = typeof payments.$inferSelect;
export type InsertExpense = z.infer<typeof insertExpenseSchema>;
export type Expense = typeof expenses.$inferSelect;
export type AccessLog = typeof accessLogs.$inferSelect;
export type InsertPack = z.infer<typeof insertPackSchema>;
export type Pack = typeof packs.$inferSelect;
export type InsertDailyClosure = z.infer<typeof insertDailyClosureSchema>;
export type DailyClosure = typeof dailyClosures.$inferSelect;
export type InsertFixedExpense = z.infer<typeof insertFixedExpenseSchema>;
export type FixedExpense = typeof fixedExpenses.$inferSelect;
export type InsertHikDevice = z.infer<typeof insertHikDeviceSchema>;
export type HikDevice = typeof hikDevices.$inferSelect;
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, serial, date, timestamp, numeric, pgEnum, boolean, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const userRoleEnum = pgEnum("user_role", ["admin", "agent"]);
export const memberStatusEnum = pgEnum("member_status", ["active", "inactive"]);
export const genderEnum = pgEnum("gender", ["male", "female"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["active", "expired", "cancelled", "paused"]);
export const paymentMethodEnum = pgEnum("payment_method", ["cash", "card", "transfer", "check"]);
export const expenseCategoryEnum = pgEnum("expense_category", ["rent", "salary", "electricity", "equipment", "maintenance", "cleaning", "transport", "plumbing", "technician", "supplies", "wifi", "other"]);
export const accessStatusEnum = pgEnum("access_status", ["granted", "denied"]);
export const closureStatusEnum = pgEnum("closure_status", ["pending", "closed"]);

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  displayName: text("display_name"),
  role: userRoleEnum("role").notNull().default("admin"),
  permissions: text("permissions").array(),
  clubId: varchar("club_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const clubs = pgTable("clubs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
});

export const members = pgTable("members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  memberNumber: serial("member_number"),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  cin: text("cin"),
  birthDate: text("birth_date"),
  gender: genderEnum("gender"),
  registrationDate: text("registration_date").notNull(),
  status: memberStatusEnum("status").notNull().default("inactive"),
  accessCode: text("access_code").notNull(),
  address: text("address"),
  photo: text("photo"),
  notes: text("notes"),
  balance: numeric("balance", { precision: 10, scale: 2 }).default("0"),
  waSentCount: integer("wa_sent_count").default(0),
  isBeginner: boolean("is_beginner").default(false),
  referredById: varchar("referred_by_id"),
  referralRewardApplied: boolean("referral_reward_applied").default(false),
}, (t) => ({
  clubIdx: index("members_club_id_idx").on(t.clubId),
  accessCodeIdx: index("members_access_code_idx").on(t.clubId, t.accessCode),
}));

export const subscriptions = pgTable("subscriptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  packId: varchar("pack_id"),
  type: text("type").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
  paidAmount: numeric("paid_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  status: subscriptionStatusEnum("status").notNull().default("active"),
  isRenewal: boolean("is_renewal").default(false),
  isTrialSession: boolean("is_trial_session").default(false),
  createdAt: text("created_at"),
}, (t) => ({
  clubIdx: index("subscriptions_club_id_idx").on(t.clubId),
  memberIdx: index("subscriptions_member_id_idx").on(t.memberId),
  endDateIdx: index("subscriptions_end_date_idx").on(t.clubId, t.endDate),
}));

export const payments = pgTable("payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  subscriptionId: varchar("subscription_id").notNull().references(() => subscriptions.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  method: paymentMethodEnum("method").notNull(),
  reference: text("reference"),
  comment: text("comment"),
  date: text("date").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => ({
  clubIdx: index("payments_club_id_idx").on(t.clubId),
  memberIdx: index("payments_member_id_idx").on(t.memberId),
  dateIdx: index("payments_date_idx").on(t.clubId, t.date),
}));

export const expenses = pgTable("expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  title: text("title").notNull(),
  category: expenseCategoryEnum("category").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  date: text("date").notNull(),
  description: text("description"),
}, (t) => ({
  clubIdx: index("expenses_club_id_idx").on(t.clubId),
  dateIdx: index("expenses_date_idx").on(t.clubId, t.date),
}));

export const packs = pgTable("packs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  name: text("name").notNull(),
  durationDays: integer("duration_days").notNull(),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
}, (t) => ({
  clubIdx: index("packs_club_id_idx").on(t.clubId),
}));

export const accessLogs = pgTable("access_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  memberId: varchar("member_id").references(() => members.id),
  accessCode: text("access_code").notNull(),
  accessTime: timestamp("access_time").notNull().defaultNow(),
  status: accessStatusEnum("status").notNull(),
}, (t) => ({
  clubIdx: index("access_logs_club_id_idx").on(t.clubId),
  memberIdx: index("access_logs_member_id_idx").on(t.memberId),
  timeIdx: index("access_logs_time_idx").on(t.clubId, t.accessTime),
}));

export const dailyClosures = pgTable("daily_closures", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  date: text("date").notNull(),
  dateEnd: text("date_end"),
  totalIncome: numeric("total_income", { precision: 10, scale: 2 }).notNull().default("0"),
  totalExpenses: numeric("total_expenses", { precision: 10, scale: 2 }).notNull().default("0"),
  totalTrialSessions: numeric("total_trial_sessions", { precision: 10, scale: 2 }).notNull().default("0"),
  netAmount: numeric("net_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  transferMethod: text("transfer_method"),
  transferReference: text("transfer_reference"),
  notes: text("notes"),
  closedBy: varchar("closed_by").references(() => users.id),
  status: closureStatusEnum("status").notNull().default("pending"),
  closedAt: timestamp("closed_at"),
});

export const hikDevices = pgTable("hik_devices", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  name: text("name").notNull(),
  ip: text("ip").notNull(),
  port: integer("port").default(80),
  username: text("username").notNull().default("admin"),
  password: text("password").notNull(),
  isActive: boolean("is_active").default(true),
  role: varchar("role", { length: 20 }).default("entrance"),
  doorNo: integer("door_no").default(1),
});

export const fixedExpenses = pgTable("fixed_expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clubId: varchar("club_id").notNull().references(() => clubs.id),
  title: text("title").notNull(),
  category: expenseCategoryEnum("category").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
});

export const AVAILABLE_PERMISSIONS = [
  "dashboard",
  "clubs",
  "members",
  "subscriptions",
  "payments",
  "credits",
  "expenses",
  "agents",
  "closures",
] as const;

export const insertUserSchema = createInsertSchema(users).pick({ username: true, password: true }).extend({
  displayName: z.string().optional(),
  role: z.enum(["admin", "agent"]).optional(),
  permissions: z.array(z.string()).optional(),
  clubId: z.string().optional().nullable(),
});
export const insertClubSchema = createInsertSchema(clubs).omit({ id: true });
export const insertMemberSchema = createInsertSchema(members).omit({ id: true }).extend({
  referralCode: z.string().optional(),
});
export const insertSubscriptionSchema = createInsertSchema(subscriptions).omit({ id: true });
export const insertPaymentSchema = createInsertSchema(payments).omit({ id: true });
export const insertExpenseSchema = createInsertSchema(expenses).omit({ id: true });
export const insertPackSchema = createInsertSchema(packs).omit({ id: true });
export const insertDailyClosureSchema = createInsertSchema(dailyClosures).omit({ id: true });
export const insertFixedExpenseSchema = createInsertSchema(fixedExpenses).omit({ id: true });
export const insertHikDeviceSchema = createInsertSchema(hikDevices).omit({ id: true });

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertClub = z.infer<typeof insertClubSchema>;
export type Club = typeof clubs.$inferSelect;
export type InsertMember = z.infer<typeof insertMemberSchema>;
export type Member = typeof members.$inferSelect;
export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type Subscription = typeof subscriptions.$inferSelect;
export type InsertPayment = z.infer<typeof insertPaymentSchema>;
export type Payment = typeof payments.$inferSelect;
export type InsertExpense = z.infer<typeof insertExpenseSchema>;
export type Expense = typeof expenses.$inferSelect;
export type AccessLog = typeof accessLogs.$inferSelect;
export type InsertPack = z.infer<typeof insertPackSchema>;
export type Pack = typeof packs.$inferSelect;
export type InsertDailyClosure = z.infer<typeof insertDailyClosureSchema>;
export type DailyClosure = typeof dailyClosures.$inferSelect;
export type InsertFixedExpense = z.infer<typeof insertFixedExpenseSchema>;
export type FixedExpense = typeof fixedExpenses.$inferSelect;
export type InsertHikDevice = z.infer<typeof insertHikDeviceSchema>;
export type HikDevice = typeof hikDevices.$inferSelect;
