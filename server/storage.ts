import { db } from "./db";
import { eq, and, sql, gte, lte, desc, asc, ne, inArray } from "drizzle-orm";
import {
  users, clubs, members, subscriptions, payments, expenses, accessLogs, packs, dailyClosures, fixedExpenses, hikDevices,
  type InsertUser, type User, type InsertClub, type Club,
  type InsertMember, type Member, type InsertSubscription, type Subscription,
  type InsertPayment, type Payment, type InsertExpense, type Expense, type AccessLog,
  type InsertPack, type Pack, type InsertDailyClosure, type DailyClosure,
  type InsertFixedExpense, type FixedExpense, type InsertHikDevice, type HikDevice,
} from "@shared/schema";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUsers(clubId?: string): Promise<User[]>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, data: Partial<InsertUser>): Promise<User>;
  deleteUser(id: string): Promise<void>;

  getClubs(): Promise<Club[]>;
  getClub(id: string): Promise<Club | undefined>;
  createClub(club: InsertClub): Promise<Club>;
  updateClub(id: string, club: Partial<InsertClub>): Promise<Club>;
  deleteClub(id: string): Promise<void>;

  getMembers(clubId: string): Promise<Member[]>;
  getMembersPaginated(clubId: string, opts: { page: number; limit: number; search?: string; status?: string; gender?: string; sort?: string }): Promise<{ members: any[]; total: number; page: number; totalPages: number }>;
  getMember(id: string): Promise<Member | undefined>;
  getMemberByAccessCode(clubId: string, accessCode: string): Promise<Member | undefined>;
  createMember(member: InsertMember): Promise<Member>;
  getMemberByNumber(clubId: string, memberNumber: number): Promise<Member | undefined>;
  applyReferralReward(memberId: string): Promise<{ referrerId: string; referrerExtended: boolean } | null>;
  getReferrals(clubId: string): Promise<any[]>;
  getReferralLeaderboard(clubId: string): Promise<any[]>;
  updateMember(id: string, member: Partial<InsertMember>): Promise<Member>;
  deleteMember(id: string): Promise<void>;

  getSubscriptions(clubId: string): Promise<(Subscription & { memberName: string })[]>;
  getSubscription(id: string): Promise<Subscription | undefined>;
  getActiveSubscription(memberId: string): Promise<Subscription | undefined>;
  getMemberSubscriptions(memberId: string): Promise<Subscription[]>;
  createSubscription(sub: InsertSubscription): Promise<Subscription>;
  updateSubscription(id: string, sub: Partial<InsertSubscription>): Promise<Subscription>;
  deleteSubscription(id: string): Promise<void>;

  getPayments(clubId: string): Promise<(Payment & { memberName: string; packName: string })[]>;
  getMemberPayments(memberId: string): Promise<Payment[]>;
  createPayment(payment: InsertPayment): Promise<Payment>;

  getExpenses(clubId: string): Promise<Expense[]>;
  getExpense(id: string): Promise<Expense | undefined>;
  createExpense(expense: InsertExpense): Promise<Expense>;
  updateExpense(id: string, expense: Partial<InsertExpense>): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;

  getPacks(clubId: string): Promise<Pack[]>;
  getPack(id: string): Promise<Pack | undefined>;
  createPack(pack: InsertPack): Promise<Pack>;
  updatePack(id: string, data: Partial<InsertPack>): Promise<Pack>;
  deletePack(id: string): Promise<void>;

  createAccessLog(log: { clubId: string; memberId: string | null; accessCode: string; status: "granted" | "denied" }): Promise<void>;
  getAccessLogs(clubId: string, date: string): Promise<AccessLog[]>;
  getMemberAccessLogs(memberId: string): Promise<AccessLog[]>;

  getDailyClosures(clubId: string): Promise<(DailyClosure & { closedByName?: string })[]>;
  getDailyClosure(id: string): Promise<DailyClosure | undefined>;
  getDailyClosureByDate(clubId: string, date: string): Promise<DailyClosure | undefined>;
  getDailyClosureByRange(clubId: string, dateFrom: string, dateTo: string): Promise<DailyClosure | undefined>;
  createDailyClosure(closure: InsertDailyClosure): Promise<DailyClosure>;
  updateDailyClosure(id: string, data: Partial<InsertDailyClosure>): Promise<DailyClosure>;
  getClosureData(clubId: string, dateFrom: string, dateTo?: string): Promise<any>;

  getFixedExpenses(clubId: string): Promise<FixedExpense[]>;
  getFixedExpense(id: string): Promise<FixedExpense | undefined>;
  createFixedExpense(data: InsertFixedExpense): Promise<FixedExpense>;
  updateFixedExpense(id: string, data: Partial<InsertFixedExpense>): Promise<FixedExpense>;
  deleteFixedExpense(id: string): Promise<void>;

  getBirthdayMembers(clubId: string, filter: "today" | "week" | "month"): Promise<Member[]>;

  getDashboardStats(clubId: string, date?: string, dateFrom?: string, dateTo?: string): Promise<any>;
  getMemberProfile(memberId: string): Promise<any>;
  getAnalytics(clubId: string): Promise<any>;
  getGenderReport(clubId: string, from?: string, to?: string): Promise<any>;

  getHikDevices(clubId: string): Promise<HikDevice[]>;
  getHikDevice(id: string): Promise<HikDevice | undefined>;
  createHikDevice(data: InsertHikDevice): Promise<HikDevice>;
  updateHikDevice(id: string, data: Partial<InsertHikDevice>): Promise<HikDevice>;
  deleteHikDevice(id: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string) {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string) {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async getUsers(clubId?: string) {
    if (clubId) {
      return db.select().from(users).where(
        sql`(${users.clubId} = ${clubId} OR ${users.clubId} IS NULL)`
      ).orderBy(users.username);
    }
    return db.select().from(users).orderBy(users.username);
  }

  async createUser(user: InsertUser) {
    const [created] = await db.insert(users).values(user).returning();
    return created;
  }

  async updateUser(id: string, data: Partial<InsertUser>) {
    const [updated] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return updated;
  }

  async deleteUser(id: string) {
    await db.delete(users).where(eq(users.id, id));
  }

  async getClubs() {
    return db.select().from(clubs);
  }

  async getClub(id: string) {
    const [club] = await db.select().from(clubs).where(eq(clubs.id, id));
    return club;
  }

  async createClub(club: InsertClub) {
    const [created] = await db.insert(clubs).values(club).returning();
    return created;
  }

  async updateClub(id: string, data: Partial<InsertClub>) {
    const [updated] = await db.update(clubs).set(data).where(eq(clubs.id, id)).returning();
    return updated;
  }

  async deleteClub(id: string) {
    await db.delete(clubs).where(eq(clubs.id, id));
  }

  async getMembers(clubId: string) {
    const membersList = await db.select().from(members).where(eq(members.clubId, clubId)).orderBy(desc(members.memberNumber));
    const today = new Date().toISOString().split("T")[0];
    const subs = await db.select().from(subscriptions).where(eq(subscriptions.clubId, clubId));
    const expirationMap = new Map<string, string>();
    const hasActiveSub = new Set<string>();
    for (const s of subs) {
      if (s.status === "active" && s.endDate >= today) {
        hasActiveSub.add(s.memberId);
        const current = expirationMap.get(s.memberId);
        if (!current || s.endDate > current) {
          expirationMap.set(s.memberId, s.endDate);
        }
      }
    }
    // Batch any status corrections into two single SQL UPDATEs and fire them
    // in the background (no await) instead of one round-trip per member. The
    // previous loop did N awaited UPDATEs on every list read — a major
    // PostgreSQL compute hotspot, especially because /api/hik/attendance
    // calls getMembers() on every refresh.
    const toDeactivate: string[] = [];
    const toActivate: string[] = [];
    for (const m of membersList) {
      const shouldBeActive = hasActiveSub.has(m.id);
      if (m.status === "active" && !shouldBeActive) {
        m.status = "inactive";
        toDeactivate.push(m.id);
      } else if (m.status === "inactive" && shouldBeActive) {
        m.status = "active";
        toActivate.push(m.id);
      }
    }
    if (toDeactivate.length) {
      db.update(members).set({ status: "inactive" }).where(inArray(members.id, toDeactivate)).catch(() => {});
    }
    if (toActivate.length) {
      db.update(members).set({ status: "active" }).where(inArray(members.id, toActivate)).catch(() => {});
    }
    return membersList.map(m => ({
      ...m,
      subscriptionEndDate: expirationMap.get(m.id) || null,
    }));
  }

  // Paginated members list: all filtering/paging happens in SQL, so page 1
  // loads fast even with thousands of members. Status corrections are done
  // as two set-based UPDATEs (fire-and-forget) instead of loading all rows.
  async getMembersPaginated(clubId: string, opts: { page: number; limit: number; search?: string; status?: string; gender?: string; sort?: string }) {
    const today = new Date().toISOString().split("T")[0];
    // Set-based status sync. Awaited so that status filtering below always
    // sees corrected statuses (two cheap set-based UPDATEs, no row fetch).
    await Promise.all([
      db.execute(sql`
        UPDATE members m SET status = 'inactive'
        WHERE m.club_id = ${clubId} AND m.status = 'active'
          AND NOT EXISTS (
            SELECT 1 FROM subscriptions s
            WHERE s.member_id = m.id AND s.status = 'active' AND s.end_date >= ${today}
          )`),
      db.execute(sql`
        UPDATE members m SET status = 'active'
        WHERE m.club_id = ${clubId} AND m.status = 'inactive'
          AND EXISTS (
            SELECT 1 FROM subscriptions s
            WHERE s.member_id = m.id AND s.status = 'active' AND s.end_date >= ${today}
          )`),
    ]);

    const conditions = [eq(members.clubId, clubId)];
    if (opts.status === "active" || opts.status === "inactive") {
      conditions.push(eq(members.status, opts.status as any));
    }
    if (opts.gender === "male" || opts.gender === "female") {
      conditions.push(eq(members.gender, opts.gender as any));
    }
    if (opts.search && opts.search.trim()) {
      const q = `%${opts.search.trim()}%`;
      conditions.push(sql`(
        ${members.firstName} ILIKE ${q} OR
        ${members.lastName} ILIKE ${q} OR
        (${members.firstName} || ' ' || ${members.lastName}) ILIKE ${q} OR
        COALESCE(${members.cin}, '') ILIKE ${q} OR
        COALESCE(${members.phone}, '') ILIKE ${q} OR
        ${members.accessCode} ILIKE ${q} OR
        CAST(${members.memberNumber} AS TEXT) ILIKE ${q} OR
        COALESCE(${members.notes}, '') ILIKE ${q}
      )` as any);
    }
    const where = and(...conditions);
    const limit = Math.min(Math.max(opts.limit, 1), 100);
    const page = Math.max(opts.page, 1);

    const [rows, [{ count }]] = await Promise.all([
      db.select().from(members).where(where)
        .orderBy(...memberSortOrder(opts.sort, today))
        .limit(limit).offset((page - 1) * limit),
      db.select({ count: sql<number>`count(*)::int` }).from(members).where(where),
    ]);

    // Subscription expiry only for the members on this page
    let expirationMap = new Map<string, string>();
    if (rows.length) {
      const ids = rows.map(r => r.id);
      const subs = await db.select({ memberId: subscriptions.memberId, endDate: subscriptions.endDate })
        .from(subscriptions)
        .where(and(
          inArray(subscriptions.memberId, ids),
          eq(subscriptions.status, "active"),
          gte(subscriptions.endDate, today),
        ));
      for (const s of subs) {
        const cur = expirationMap.get(s.memberId);
        if (!cur || s.endDate > cur) expirationMap.set(s.memberId, s.endDate);
      }
    }

    return {
      members: rows.map(m => ({ ...m, subscriptionEndDate: expirationMap.get(m.id) || null })),
      total: count,
      page,
      totalPages: Math.max(1, Math.ceil(count / limit)),
    };
  }

  async getMember(id: string) {
    const [member] = await db.select().from(members).where(eq(members.id, id));
    return member;
  }

  async getMemberByAccessCode(clubId: string, accessCode: string) {
    const [member] = await db.select().from(members)
      .where(and(eq(members.clubId, clubId), eq(members.accessCode, accessCode)));
    return member;
  }

  async createMember(member: InsertMember) {
    const { referralCode, ...rest } = member as any;
    let referredById: string | null = null;
    if (referralCode && typeof referralCode === "string") {
      const code = referralCode.trim().toUpperCase().replace(/^REF[-]?/, "");
      const num = parseInt(code, 10);
      if (!isNaN(num) && rest.clubId) {
        const all = await db.select().from(members).where(eq(members.clubId, rest.clubId));
        const referrer = all.find(m => m.memberNumber === num);
        if (referrer) referredById = referrer.id;
      }
    }
    const [created] = await db.insert(members).values({ ...rest, referredById }).returning();
    return created;
  }

  async getMemberByNumber(clubId: string, memberNumber: number) {
    const all = await db.select().from(members).where(eq(members.clubId, clubId));
    return all.find(m => m.memberNumber === memberNumber);
  }

  async applyReferralReward(memberId: string) {
    const [member] = await db.select().from(members).where(eq(members.id, memberId));
    if (!member || !member.referredById || member.referralRewardApplied) return null;
    const today = new Date().toISOString().split("T")[0];
    const memberSubs = await db.select().from(subscriptions)
      .where(and(eq(subscriptions.memberId, memberId)))
      .orderBy(desc(subscriptions.endDate));
    const newestSub = memberSubs.find(s => !s.isTrialSession);
    if (!newestSub) return null;
    const extendDate = (dateStr: string): string => {
      const d = new Date(dateStr);
      d.setDate(d.getDate() + 7);
      return d.toISOString().split("T")[0];
    };
    await db.update(subscriptions).set({ endDate: extendDate(newestSub.endDate) }).where(eq(subscriptions.id, newestSub.id));
    const referrerSubs = await db.select().from(subscriptions)
      .where(and(
        eq(subscriptions.memberId, member.referredById),
        eq(subscriptions.status, "active"),
        gte(subscriptions.endDate, today),
      ))
      .orderBy(desc(subscriptions.endDate));
    const refSub = referrerSubs.find(s => !s.isTrialSession) || referrerSubs[0];
    if (refSub) {
      await db.update(subscriptions).set({ endDate: extendDate(refSub.endDate) }).where(eq(subscriptions.id, refSub.id));
    }
    await db.update(members).set({ referralRewardApplied: true }).where(eq(members.id, memberId));
    return { referrerId: member.referredById, referrerExtended: !!refSub };
  }

  async getReferrals(clubId: string) {
    const all = await db.select().from(members).where(eq(members.clubId, clubId));
    const byId = new Map(all.map(m => [m.id, m]));
    const referred = all.filter(m => m.referredById);
    return referred.map(m => {
      const ref = byId.get(m.referredById!);
      return {
        id: m.id,
        referredName: `${m.firstName} ${m.lastName}`,
        referredNumber: m.memberNumber,
        referrerId: m.referredById,
        referrerName: ref ? `${ref.firstName} ${ref.lastName}` : "—",
        referrerNumber: ref?.memberNumber || null,
        rewardApplied: !!m.referralRewardApplied,
      };
    });
  }

  async getReferralLeaderboard(clubId: string) {
    const all = await db.select().from(members).where(eq(members.clubId, clubId));
    const counts = new Map<string, { total: number; rewarded: number }>();
    for (const m of all) {
      if (!m.referredById) continue;
      const c = counts.get(m.referredById) || { total: 0, rewarded: 0 };
      c.total++;
      if (m.referralRewardApplied) c.rewarded++;
      counts.set(m.referredById, c);
    }
    const result = Array.from(counts.entries()).map(([id, c]) => {
      const ref = all.find(m => m.id === id);
      return {
        id,
        memberName: ref ? `${ref.firstName} ${ref.lastName}` : "—",
        memberNumber: ref?.memberNumber || null,
        phone: ref?.phone || null,
        totalReferrals: c.total,
        rewardedReferrals: c.rewarded,
      };
    });
    result.sort((a, b) => b.totalReferrals - a.totalReferrals);
    return result;
  }

  async updateMember(id: string, data: Partial<InsertMember>) {
    const [updated] = await db.update(members).set(data).where(eq(members.id, id)).returning();
    return updated;
  }

  async deleteMember(id: string) {
    await db.delete(accessLogs).where(eq(accessLogs.memberId, id));
    await db.delete(payments).where(eq(payments.memberId, id));
    await db.delete(subscriptions).where(eq(subscriptions.memberId, id));
    await db.delete(members).where(eq(members.id, id));
  }

  async getSubscriptions(clubId: string) {
    const subs = await db.select().from(subscriptions).where(eq(subscriptions.clubId, clubId)).orderBy(desc(subscriptions.startDate));
    const membersList = await db.select().from(members).where(eq(members.clubId, clubId));
    const memberMap = new Map(membersList.map(m => [m.id, `${m.firstName} ${m.lastName}`]));
    return subs.map(s => ({ ...s, memberName: memberMap.get(s.memberId) || "Unknown" }));
  }

  async getSubscription(id: string) {
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.id, id));
    return sub;
  }

  async getActiveSubscription(memberId: string) {
    const today = new Date().toISOString().split("T")[0];
    const [sub] = await db.select().from(subscriptions)
      .where(and(
        eq(subscriptions.memberId, memberId),
        eq(subscriptions.status, "active"),
        lte(subscriptions.startDate, today),
        gte(subscriptions.endDate, today),
      ));
    return sub;
  }

  async getMemberSubscriptions(memberId: string) {
    return db.select().from(subscriptions)
      .where(eq(subscriptions.memberId, memberId))
      .orderBy(desc(subscriptions.startDate));
  }

  async createSubscription(sub: InsertSubscription) {
    const [created] = await db.insert(subscriptions).values(sub).returning();
    const today = new Date().toISOString().split("T")[0];
    if (created.endDate >= today) {
      await db.update(members).set({ status: "active" }).where(eq(members.id, created.memberId));
    }
    return created;
  }

  async updateSubscription(id: string, data: Partial<InsertSubscription>) {
    const [updated] = await db.update(subscriptions).set(data).where(eq(subscriptions.id, id)).returning();
    return updated;
  }

  async deleteSubscription(id: string) {
    await db.delete(payments).where(eq(payments.subscriptionId, id));
    await db.delete(subscriptions).where(eq(subscriptions.id, id));
  }

  async getPayments(clubId: string) {
    const pays = await db.select().from(payments).where(eq(payments.clubId, clubId)).orderBy(desc(payments.date));
    const membersList = await db.select().from(members).where(eq(members.clubId, clubId));
    const memberMap = new Map(membersList.map(m => [m.id, `${m.firstName} ${m.lastName}`]));
    const subsList = await db.select().from(subscriptions).where(eq(subscriptions.clubId, clubId));
    const subMap = new Map(subsList.map(s => [s.id, s.type]));
    return pays.map(p => ({ ...p, memberName: memberMap.get(p.memberId) || "Unknown", packName: subMap.get(p.subscriptionId) || "—" }));
  }

  async getMemberPayments(memberId: string) {
    return db.select().from(payments)
      .where(eq(payments.memberId, memberId))
      .orderBy(desc(payments.date));
  }

  async createPayment(payment: InsertPayment) {
    const [created] = await db.insert(payments).values(payment).returning();
    const sub = await this.getSubscription(payment.subscriptionId);
    if (sub) {
      const newPaid = parseFloat(sub.paidAmount) + parseFloat(payment.amount);
      await this.updateSubscription(sub.id, { paidAmount: newPaid.toFixed(2) } as any);
    }
    return created;
  }

  async getExpenses(clubId: string) {
    return db.select().from(expenses).where(eq(expenses.clubId, clubId)).orderBy(desc(expenses.date));
  }

  async getExpense(id: string) {
    const [exp] = await db.select().from(expenses).where(eq(expenses.id, id));
    return exp;
  }

  async createExpense(expense: InsertExpense) {
    const [created] = await db.insert(expenses).values(expense).returning();
    return created;
  }

  async updateExpense(id: string, data: Partial<InsertExpense>) {
    const [updated] = await db.update(expenses).set(data).where(eq(expenses.id, id)).returning();
    return updated;
  }

  async deleteExpense(id: string) {
    await db.delete(expenses).where(eq(expenses.id, id));
  }

  async getFixedExpenses(clubId: string) {
    return db.select().from(fixedExpenses).where(eq(fixedExpenses.clubId, clubId));
  }

  async getFixedExpense(id: string) {
    const [fe] = await db.select().from(fixedExpenses).where(eq(fixedExpenses.id, id));
    return fe;
  }

  async createFixedExpense(data: InsertFixedExpense) {
    const [created] = await db.insert(fixedExpenses).values(data).returning();
    return created;
  }

  async updateFixedExpense(id: string, data: Partial<InsertFixedExpense>) {
    const [updated] = await db.update(fixedExpenses).set(data).where(eq(fixedExpenses.id, id)).returning();
    return updated;
  }

  async deleteFixedExpense(id: string) {
    await db.delete(fixedExpenses).where(eq(fixedExpenses.id, id));
  }

  async getPacks(clubId: string) {
    return db.select().from(packs).where(eq(packs.clubId, clubId));
  }

  async getPack(id: string) {
    const [pack] = await db.select().from(packs).where(eq(packs.id, id));
    return pack;
  }

  async createPack(pack: InsertPack) {
    const [created] = await db.insert(packs).values(pack).returning();
    return created;
  }

  async updatePack(id: string, data: Partial<InsertPack>) {
    const [updated] = await db.update(packs).set(data).where(eq(packs.id, id)).returning();
    return updated;
  }

  async deletePack(id: string) {
    await db.delete(packs).where(eq(packs.id, id));
  }

  async createAccessLog(log: { clubId: string; memberId: string | null; accessCode: string; status: "granted" | "denied" }) {
    await db.insert(accessLogs).values(log);
  }

  async getAccessLogs(clubId: string, date: string) {
    return db.select().from(accessLogs)
      .where(eq(accessLogs.clubId, clubId))
      .orderBy(desc(accessLogs.accessTime));
  }

  async getMemberAccessLogs(memberId: string) {
    return db.select().from(accessLogs)
      .where(eq(accessLogs.memberId, memberId))
      .orderBy(desc(accessLogs.accessTime));
  }

  async getDailyClosures(clubId: string) {
    const closures = await db.select().from(dailyClosures)
      .where(eq(dailyClosures.clubId, clubId))
      .orderBy(desc(dailyClosures.date));
    const allUsers = await db.select().from(users);
    const userMap = new Map(allUsers.map(u => [u.id, u.displayName || u.username]));
    return closures.map(c => ({
      ...c,
      closedByName: c.closedBy ? userMap.get(c.closedBy) || "Unknown" : undefined,
    }));
  }

  async getDailyClosure(id: string) {
    const [closure] = await db.select().from(dailyClosures).where(eq(dailyClosures.id, id));
    return closure;
  }

  async getDailyClosureByDate(clubId: string, date: string) {
    const [closure] = await db.select().from(dailyClosures)
      .where(and(eq(dailyClosures.clubId, clubId), eq(dailyClosures.date, date)));
    return closure;
  }

  async getDailyClosureByRange(clubId: string, dateFrom: string, dateTo: string) {
    const allClosures = await db.select().from(dailyClosures)
      .where(eq(dailyClosures.clubId, clubId));
    return allClosures.find(c => {
      const cEnd = c.dateEnd || c.date;
      return c.date === dateFrom && cEnd === dateTo;
    });
  }

  async createDailyClosure(closure: InsertDailyClosure) {
    const [created] = await db.insert(dailyClosures).values(closure).returning();
    return created;
  }

  async updateDailyClosure(id: string, data: Partial<InsertDailyClosure>) {
    const [updated] = await db.update(dailyClosures).set(data).where(eq(dailyClosures.id, id)).returning();
    return updated;
  }

  async getClosureData(clubId: string, dateFrom: string, dateTo?: string) {
    const endDate = dateTo || dateFrom;
    const allPayments = await db.select().from(payments).where(eq(payments.clubId, clubId));
    const allExpenses = await db.select().from(expenses).where(eq(expenses.clubId, clubId));
    const allSubs = await db.select().from(subscriptions).where(eq(subscriptions.clubId, clubId));
    const allMembers = await db.select().from(members).where(eq(members.clubId, clubId));

    const isInRange = (d: string) => {
      const dateOnly = d.includes("T") ? d.split("T")[0] : d;
      return dateOnly >= dateFrom && dateOnly <= endDate;
    };

    const dayPayments = allPayments.filter(p => isInRange(p.date));
    const dayExpenses = allExpenses.filter(e => isInRange(e.date));

    const totalIncome = dayPayments.reduce((s, p) => s + parseFloat(p.amount), 0);
    const totalExpensesAmt = dayExpenses.reduce((s, e) => s + parseFloat(e.amount), 0);

    const trialSubs = allSubs.filter(s => s.isTrialSession && isInRange(s.startDate));
    const totalTrialSessions = trialSubs.reduce((s, sub) => s + parseFloat(sub.paidAmount), 0);

    const byMethod: Record<string, number> = { cash: 0, card: 0, transfer: 0, check: 0 };
    dayPayments.forEach(p => {
      byMethod[p.method] = (byMethod[p.method] || 0) + parseFloat(p.amount);
    });

    const newSubs = allSubs.filter(s => isInRange(s.startDate) && !s.isRenewal && !s.isTrialSession);
    const renewals = allSubs.filter(s => isInRange(s.startDate) && s.isRenewal);
    const trials = allSubs.filter(s => isInRange(s.startDate) && s.isTrialSession);

    const paymentDetails = dayPayments.map(p => {
      const member = allMembers.find(m => m.id === p.memberId);
      const sub = allSubs.find(s => s.id === p.subscriptionId);
      return {
        id: p.id,
        memberName: member ? `${member.firstName} ${member.lastName}` : "Unknown",
        amount: parseFloat(p.amount),
        method: p.method,
        type: sub?.type || "",
        isRenewal: sub?.isRenewal || false,
        isTrialSession: sub?.isTrialSession || false,
        date: p.date,
      };
    });

    const expenseDetails = dayExpenses.map(e => ({
      id: e.id,
      title: e.title,
      category: e.category,
      amount: parseFloat(e.amount),
    }));

    return {
      totalIncome,
      totalExpenses: totalExpensesAmt,
      totalTrialSessions,
      netAmount: totalIncome - totalExpensesAmt,
      byMethod,
      newSubscriptions: newSubs.length,
      renewals: renewals.length,
      trialSessions: trials.length,
      paymentDetails,
      expenseDetails,
    };
  }

  async getBirthdayMembers(clubId: string, filter: "today" | "week" | "month"): Promise<Member[]> {
    const allMembers = await this.getMembers(clubId);
    const now = new Date();
    const todayMonth = now.getMonth() + 1;
    const todayDay = now.getDate();

    return allMembers.filter((m) => {
      if (!m.birthDate) return false;
      const parts = m.birthDate.split("-");
      if (parts.length < 3) return false;
      const mm = parseInt(parts[1], 10);
      const dd = parseInt(parts[2], 10);

      if (filter === "today") {
        return mm === todayMonth && dd === todayDay;
      } else if (filter === "week") {
        // Birthday within next 7 days (inclusive)
        const year = now.getFullYear();
        let birthday = new Date(year, mm - 1, dd);
        // If already passed this year, use next year
        const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        if (birthday < todayMidnight) birthday = new Date(year + 1, mm - 1, dd);
        const diffMs = birthday.getTime() - todayMidnight.getTime();
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays < 7;
      } else {
        return mm === todayMonth;
      }
    });
  }

  async getMemberProfile(memberId: string) {
    const member = await this.getMember(memberId);
    if (!member) return null;

    const memberSubs = await this.getMemberSubscriptions(memberId);
    const memberPayments = await this.getMemberPayments(memberId);
    const memberLogs = await this.getMemberAccessLogs(memberId);

    const today = new Date().toISOString().split("T")[0];
    const activeSubs = memberSubs.filter(s =>
      s.status === "active" && s.startDate <= today && s.endDate >= today
    );

    // Auto-correct member status if it drifts. We update local object
    // immediately and fire the DB write in the background (no await) so we
    // don't block the response. Read-write-on-every-read was a major
    // contributor to PostgreSQL compute usage.
    const shouldBeActive = activeSubs.length > 0;
    if (member.status === "active" && !shouldBeActive) {
      member.status = "inactive";
      db.update(members).set({ status: "inactive" }).where(eq(members.id, member.id)).catch(() => {});
    } else if (member.status === "inactive" && shouldBeActive) {
      member.status = "active";
      db.update(members).set({ status: "active" }).where(eq(members.id, member.id)).catch(() => {});
    }

    const totalSubscriptions = memberSubs.reduce((sum, s) => sum + parseFloat(s.totalAmount), 0);
    const totalPaid = memberPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);

    return {
      member,
      subscriptions: memberSubs,
      activeSubscriptions: activeSubs,
      payments: memberPayments,
      accessLogs: memberLogs.slice(0, 50),
      stats: {
        totalSubscriptions,
        totalPaid,
        // What the member still owes: each subscription's total minus what was paid on it (payments included).
        balance: Math.round(memberSubs
          .filter(s => s.status !== "cancelled")
          .reduce((sum, s) => sum + Math.max(0, parseFloat(s.totalAmount) - parseFloat(s.paidAmount)), 0) * 100) / 100,
      },
    };
  }

  // Tiny in-memory TTL cache for dashboard responses. The dashboard is the
  // single most expensive endpoint (loads all club data for aggregation) and
  // is hit on every page load. A 30-second cache makes rapid navigation /
  // refreshes essentially free, at the cost of 30-second stale numbers.
  private dashboardCache = new Map<string, { at: number; data: any }>();
  private readonly DASHBOARD_TTL_MS = 30_000;
  invalidateDashboardCache(clubId?: string) {
    if (clubId) {
      for (const k of Array.from(this.dashboardCache.keys())) {
        if (k.startsWith(clubId + "|")) this.dashboardCache.delete(k);
      }
    } else {
      this.dashboardCache.clear();
    }
  }

  async getDashboardStats(clubId: string, dateParam?: string, dateFrom?: string, dateTo?: string) {
    const cacheKey = `${clubId}|${dateParam || ""}|${dateFrom || ""}|${dateTo || ""}`;
    const cached = this.dashboardCache.get(cacheKey);
    if (cached && Date.now() - cached.at < this.DASHBOARD_TTL_MS) return cached.data;

    const today = dateParam || new Date().toISOString().split("T")[0];
    const rangeFrom = dateFrom || today;
    const rangeTo = dateTo || today;
    const monthStart = today.substring(0, 7) + "-01";
    const yearStart = today.substring(0, 4) + "-01-01";
    const weekStart = (() => {
      const d = new Date(today + "T00:00:00");
      const day = d.getDay();
      const diff = day === 0 ? 6 : day - 1;
      d.setDate(d.getDate() - diff);
      return d.toISOString().split("T")[0];
    })();

    const allPayments = await db.select().from(payments).where(eq(payments.clubId, clubId));
    const allExpenses = await db.select().from(expenses).where(eq(expenses.clubId, clubId));
    const allSubs = await db.select().from(subscriptions).where(eq(subscriptions.clubId, clubId));
    const allLogs = await db.select().from(accessLogs).where(eq(accessLogs.clubId, clubId));
    const allMembers = await db.select().from(members).where(eq(members.clubId, clubId));

    const isInRange = (d: string) => {
      const dateOnly = d.includes("T") ? d.split("T")[0] : d;
      return dateOnly >= rangeFrom && dateOnly <= rangeTo;
    };

    const rangePayments = allPayments.filter(p => isInRange(p.date));
    const rangeRevenue = rangePayments.reduce((s, p) => s + parseFloat(p.amount), 0);
    const normalizeDate = (d: string) => d.includes("T") ? d.split("T")[0] : d;
    const weekRevenue = allPayments.filter(p => normalizeDate(p.date) >= weekStart).reduce((s, p) => s + parseFloat(p.amount), 0);
    const monthRevenue = allPayments.filter(p => normalizeDate(p.date) >= monthStart).reduce((s, p) => s + parseFloat(p.amount), 0);
    const yearRevenue = allPayments.filter(p => normalizeDate(p.date) >= yearStart).reduce((s, p) => s + parseFloat(p.amount), 0);

    const rangeByMethod: Record<string, number> = { cash: 0, card: 0, transfer: 0, check: 0 };
    rangePayments.forEach(p => {
      rangeByMethod[p.method] = (rangeByMethod[p.method] || 0) + parseFloat(p.amount);
    });

    const rangeExpenses = allExpenses.filter(e => e.date >= rangeFrom && e.date <= rangeTo).reduce((s, e) => s + parseFloat(e.amount), 0);
    const weekExpenses = allExpenses.filter(e => e.date >= weekStart).reduce((s, e) => s + parseFloat(e.amount), 0);
    const monthExpenses = allExpenses.filter(e => e.date >= monthStart).reduce((s, e) => s + parseFloat(e.amount), 0);
    const yearExpenses = allExpenses.filter(e => e.date >= yearStart).reduce((s, e) => s + parseFloat(e.amount), 0);

    const credits = allSubs.reduce((acc, s) => {
      const credit = parseFloat(s.totalAmount) - parseFloat(s.paidAmount);
      if (credit > 0) {
        acc.total += credit;
        acc.memberIds.add(s.memberId);
      }
      return acc;
    }, { total: 0, memberIds: new Set<string>() });

    const monthCredits = allSubs.filter(s => s.startDate >= monthStart).reduce((acc, s) => {
      const credit = parseFloat(s.totalAmount) - parseFloat(s.paidAmount);
      return acc + (credit > 0 ? credit : 0);
    }, 0);

    const activeSubs = allSubs.filter(s => s.status === "active" && s.endDate >= today);
    const expiringToday = allSubs.filter(s => s.endDate === today && s.status === "active");
    const monthEnd = new Date(today);
    monthEnd.setMonth(monthEnd.getMonth() + 1);
    const monthEndStr = monthEnd.toISOString().split("T")[0];
    const expiringMonth = allSubs.filter(s => s.endDate >= today && s.endDate <= monthEndStr && s.status === "active");

    const activeMembers = allMembers.filter(m => m.status === "active").length;
    const totalSubs = allSubs.filter(s => !s.isTrialSession).length;
    const renewalSubs = allSubs.filter(s => s.isRenewal && !s.isTrialSession).length;
    const renewalPercent = totalSubs > 0 ? Math.round((renewalSubs / totalSubs) * 100) : 0;
    const netProfit = rangeRevenue - rangeExpenses;

    const todayStart = new Date(today);
    const todayEnd = new Date(today + "T23:59:59");
    const todayLogs = allLogs.filter(l => {
      const t = new Date(l.accessTime);
      return t >= todayStart && t <= todayEnd;
    });
    const todayGranted = todayLogs.filter(l => l.status === "granted").length;
    const todayDenied = todayLogs.filter(l => l.status === "denied").length;

    const revenueByDayMap = new Map<string, number>();
    allPayments.filter(p => {
      const dateOnly = p.date.includes("T") ? p.date.split("T")[0] : p.date;
      return dateOnly >= monthStart;
    }).forEach(p => {
      const d = p.date.includes("T") ? p.date.split("T")[0] : p.date;
      revenueByDayMap.set(d, (revenueByDayMap.get(d) || 0) + parseFloat(p.amount));
    });
    const revenueByDay = Array.from(revenueByDayMap.entries())
      .map(([date, amount]) => ({ date, amount }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const revenueByMethodMap = new Map<string, number>();
    allPayments.forEach(p => {
      revenueByMethodMap.set(p.method, (revenueByMethodMap.get(p.method) || 0) + parseFloat(p.amount));
    });
    const revenueByMethod = Array.from(revenueByMethodMap.entries())
      .map(([method, amount]) => ({ method, amount }));

    const expByCatMap = new Map<string, number>();
    allExpenses.forEach(e => {
      expByCatMap.set(e.category, (expByCatMap.get(e.category) || 0) + parseFloat(e.amount));
    });
    const expensesByCategory = Array.from(expByCatMap.entries())
      .map(([category, amount]) => ({ category, amount }));

    const subsByTypeMap = new Map<string, number>();
    activeSubs.forEach(s => {
      subsByTypeMap.set(s.type, (subsByTypeMap.get(s.type) || 0) + 1);
    });
    const subscriptionsByType = Array.from(subsByTypeMap.entries())
      .map(([type, count]) => ({ type, count }));

    const todaySubPayments = rangePayments.map(p => {
      const member = allMembers.find(m => m.id === p.memberId);
      const sub = allSubs.find(s => s.id === p.subscriptionId);
      const credit = sub ? parseFloat(sub.totalAmount) - parseFloat(sub.paidAmount) : 0;
      return {
        id: p.id,
        memberName: member ? `${member.firstName} ${member.lastName}` : "Unknown",
        amount: parseFloat(p.amount),
        method: p.method,
        credit: credit > 0 ? credit : 0,
        time: p.date,
        isRenewal: sub?.isRenewal || false,
        isTrialSession: sub?.isTrialSession || false,
      };
    });

    const expiringTodayMembers = expiringToday.map(s => {
      const member = allMembers.find(m => m.id === s.memberId);
      return {
        id: s.id,
        memberName: member ? `${member.firstName} ${member.lastName}` : "Unknown",
        memberId: s.memberId,
        endDate: s.endDate,
        type: s.type,
        phone: member?.phone || "",
      };
    });

    const expiringMonthMembers = expiringMonth.map(s => {
      const member = allMembers.find(m => m.id === s.memberId);
      return {
        id: s.id,
        memberName: member ? `${member.firstName} ${member.lastName}` : "Unknown",
        memberId: s.memberId,
        endDate: s.endDate,
        type: s.type,
        phone: member?.phone || "",
      };
    });

    const creditByMember = new Map<string, { credit: number; type: string; startDate: string; endDate: string }>();
    allSubs.forEach(s => {
      const credit = parseFloat(s.totalAmount) - parseFloat(s.paidAmount);
      if (credit > 0) {
        const existing = creditByMember.get(s.memberId);
        if (existing) {
          existing.credit += credit;
        } else {
          creditByMember.set(s.memberId, { credit, type: s.type, startDate: s.startDate, endDate: s.endDate });
        }
      }
    });
    const membersWithCredit = Array.from(creditByMember.entries()).map(([memberId, data]) => {
      const member = allMembers.find(m => m.id === memberId);
      const startMs = new Date(data.startDate).getTime();
      const todayMs = new Date(today).getTime();
      const lateDays = Math.max(0, Math.floor((todayMs - startMs) / (1000 * 60 * 60 * 24)));
      return {
        id: memberId,
        memberName: member ? `${member.firstName} ${member.lastName}` : "Unknown",
        memberId,
        credit: data.credit,
        type: data.type,
        startDate: data.startDate,
        endDate: data.endDate,
        lateDays,
        phone: member?.phone || "",
        waSentCount: member?.waSentCount || 0,
      };
    });

    const todayNewSubs = allSubs.filter(s => s.startDate === today && !s.isRenewal && !s.isTrialSession).length;
    const todayRenewals = allSubs.filter(s => s.startDate === today && s.isRenewal).length;
    const todayTrials = allSubs.filter(s => s.startDate === today && s.isTrialSession).length;

    const existingClosure = await this.getDailyClosureByDate(clubId, today);

    const result = {
      revenue: { today: rangeRevenue, week: weekRevenue, month: monthRevenue, year: yearRevenue },
      todayByMethod: rangeByMethod,
      expenses: { today: rangeExpenses, week: weekExpenses, month: monthExpenses, year: yearExpenses },
      netProfitBreakdown: {
        week: weekRevenue - weekExpenses,
        month: monthRevenue - monthExpenses,
        year: yearRevenue - yearExpenses,
      },
      credits: { total: credits.total, membersCount: credits.memberIds.size, month: monthCredits },
      subscriptions: { active: activeSubs.length, expiringToday: expiringToday.length, expiringMonth: expiringMonth.length },
      access: { todayGranted, todayDenied },
      members: { total: allMembers.length, active: allMembers.filter(m => m.status === "active").length },
      revenueByDay,
      revenueByMethod,
      expensesByCategory,
      subscriptionsByType,
      todaySubPayments,
      expiringTodayMembers,
      expiringMonthMembers,
      membersWithCredit,
      todayBreakdown: {
        newSubscriptions: todayNewSubs,
        renewals: todayRenewals,
        trialSessions: todayTrials,
        netAmount: rangeRevenue - rangeExpenses,
      },
      closureStatus: existingClosure?.status || null,
      activeMembers,
      renewalPercent,
      netProfit,
    };
    this.dashboardCache.set(cacheKey, { at: Date.now(), data: result });
    return result;
  }

  // Gender report: member counts + revenue (chiffre) by gender, with an
  // optional payment date range. Fully SQL-aggregated — no rows are loaded
  // into JS, keeping the query cheap regardless of club size.
  async getGenderReport(clubId: string, from?: string, to?: string) {
    const payConditions = [eq(payments.clubId, clubId)];
    if (from) payConditions.push(gte(payments.date, from));
    if (to) payConditions.push(lte(payments.date, to));

    const [revenueRows, memberRows] = await Promise.all([
      db
        .select({
          gender: members.gender,
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
          payers: sql<number>`count(distinct ${payments.memberId})::int`,
        })
        .from(payments)
        .innerJoin(members, eq(payments.memberId, members.id))
        .where(and(...payConditions))
        .groupBy(members.gender),
      db
        .select({
          gender: members.gender,
          count: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where ${members.status} = 'active')::int`,
        })
        .from(members)
        .where(eq(members.clubId, clubId))
        .groupBy(members.gender),
    ]);

    const pick = (rows: any[], g: string | null) =>
      rows.find((r) => r.gender === g) || {};

    const women = pick(memberRows, "female");
    const men = pick(memberRows, "male");
    const unknown = pick(memberRows, null);
    const womenRev = pick(revenueRows, "female");
    const menRev = pick(revenueRows, "male");
    const unknownRev = pick(revenueRows, null);

    const womenCount = women.count || 0;
    const menCount = men.count || 0;
    const unknownCount = unknown.count || 0;
    const totalMembers = womenCount + menCount + unknownCount;

    const womenAmount = parseFloat(womenRev.total || "0");
    const menAmount = parseFloat(menRev.total || "0");
    const unknownAmount = parseFloat(unknownRev.total || "0");
    const totalRevenue = womenAmount + menAmount + unknownAmount;

    const pctOf = (part: number, total: number) =>
      total > 0 ? Math.round((part / total) * 1000) / 10 : 0;

    return {
      members: {
        total: totalMembers,
        women: { count: womenCount, active: women.active || 0, pct: pctOf(womenCount, totalMembers) },
        men: { count: menCount, active: men.active || 0, pct: pctOf(menCount, totalMembers) },
        unspecified: { count: unknownCount, active: unknown.active || 0, pct: pctOf(unknownCount, totalMembers) },
      },
      revenue: {
        total: totalRevenue,
        women: { amount: womenAmount, payers: womenRev.payers || 0, pct: pctOf(womenAmount, totalRevenue) },
        men: { amount: menAmount, payers: menRev.payers || 0, pct: pctOf(menAmount, totalRevenue) },
        unspecified: { amount: unknownAmount, payers: unknownRev.payers || 0, pct: pctOf(unknownAmount, totalRevenue) },
      },
      range: { from: from || null, to: to || null },
    };
  }

  async getAnalytics(clubId: string) {
    const today = new Date().toISOString().split("T")[0];
    const todayDate = new Date(today + "T00:00:00");

    const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const isoDate = (d: Date) => d.toISOString().split("T")[0];
    const monthKey = (d: string) => (d.includes("T") ? d.split("T")[0] : d).substring(0, 7);

    const monthStart = today.substring(0, 7) + "-01";
    const prevMonthDate = new Date(today);
    prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
    const prevMonthStart = isoDate(prevMonthDate).substring(0, 7) + "-01";
    const prevMonthEnd = (() => {
      const d = new Date(monthStart + "T00:00:00");
      d.setDate(d.getDate() - 1);
      return isoDate(d);
    })();

    const [allMembers, allSubs, allPayments, allExpenses, allPacks, allLogs] = await Promise.all([
      db.select().from(members).where(eq(members.clubId, clubId)),
      db.select().from(subscriptions).where(eq(subscriptions.clubId, clubId)),
      db.select().from(payments).where(eq(payments.clubId, clubId)),
      db.select().from(expenses).where(eq(expenses.clubId, clubId)),
      db.select().from(packs).where(eq(packs.clubId, clubId)),
      db.select().from(accessLogs).where(eq(accessLogs.clubId, clubId)),
    ]);

    const normDate = (d: string) => (d.includes("T") ? d.split("T")[0] : d);

    // 1. KPI OVERVIEW (this month vs last month)
    const monthRevenue = allPayments.filter(p => normDate(p.date) >= monthStart).reduce((s, p) => s + parseFloat(p.amount), 0);
    const prevMonthRevenue = allPayments.filter(p => { const d = normDate(p.date); return d >= prevMonthStart && d <= prevMonthEnd; }).reduce((s, p) => s + parseFloat(p.amount), 0);
    const monthExpenses = allExpenses.filter(e => e.date >= monthStart).reduce((s, e) => s + parseFloat(e.amount), 0);
    const prevMonthExpenses = allExpenses.filter(e => e.date >= prevMonthStart && e.date <= prevMonthEnd).reduce((s, e) => s + parseFloat(e.amount), 0);
    const activeMembersCount = allMembers.filter(m => m.status === "active").length;
    const monthNewSignups = allMembers.filter(m => normDate(m.registrationDate) >= monthStart).length;
    const prevMonthNewSignups = allMembers.filter(m => { const d = normDate(m.registrationDate); return d >= prevMonthStart && d <= prevMonthEnd; }).length;
    const outstandingCredits = allSubs.reduce((s, sub) => { const c = parseFloat(sub.totalAmount) - parseFloat(sub.paidAmount); return s + (c > 0 ? c : 0); }, 0);
    const expiredLastMonth = allSubs.filter(s => s.endDate >= prevMonthStart && s.endDate <= prevMonthEnd && !s.isTrialSession).length;
    const renewedLastMonth = allSubs.filter(s => s.isRenewal && normDate(s.startDate) >= prevMonthStart && normDate(s.startDate) <= prevMonthEnd).length;
    const churnRate = expiredLastMonth > 0 ? Math.round(((expiredLastMonth - renewedLastMonth) / expiredLastMonth) * 100) : 0;

    const kpi = {
      revenue: { current: monthRevenue, previous: prevMonthRevenue },
      activeMembers: { current: activeMembersCount, previous: 0 },
      newSignups: { current: monthNewSignups, previous: prevMonthNewSignups },
      churnRate: { current: Math.max(0, churnRate), previous: 0 },
      netProfit: { current: monthRevenue - monthExpenses, previous: prevMonthRevenue - prevMonthExpenses },
      outstandingCredits: { current: outstandingCredits, previous: 0 },
    };

    // 2. REVENUE FORECAST (next 30 days)
    const next30 = isoDate(addDays(todayDate, 30));
    const expiringSoon = allSubs.filter(s => !s.isTrialSession && s.endDate >= today && s.endDate <= next30 && s.status === "active");
    const last90Days = isoDate(addDays(todayDate, -90));
    const recentlyExpired = allSubs.filter(s => !s.isTrialSession && s.endDate >= last90Days && s.endDate < today);
    const renewedRecently = recentlyExpired.filter(rs => allSubs.some(s2 => s2.memberId === rs.memberId && s2.isRenewal && normDate(s2.startDate) >= rs.endDate));
    const renewalRate = recentlyExpired.length > 0 ? renewedRecently.length / recentlyExpired.length : 0.6;
    const expectedFromRenewals = expiringSoon.reduce((s, sub) => s + parseFloat(sub.totalAmount) * renewalRate, 0);
    const forecast = {
      expectedRevenue: Math.round(expectedFromRenewals),
      bestCase: Math.round(expiringSoon.reduce((s, sub) => s + parseFloat(sub.totalAmount), 0)),
      worstCase: Math.round(expectedFromRenewals * 0.5),
      renewalRate: Math.round(renewalRate * 100),
      expiringCount: expiringSoon.length,
      expiringList: expiringSoon
        .sort((a, b) => a.endDate.localeCompare(b.endDate))
        .slice(0, 30)
        .map(s => {
          const m = allMembers.find(mm => mm.id === s.memberId);
          return {
            id: s.id,
            memberName: m ? `${m.firstName} ${m.lastName}` : "?",
            phone: m?.phone || "",
            endDate: s.endDate,
            amount: parseFloat(s.totalAmount),
            type: s.type,
          };
        }),
    };

    // 3. AT-RISK MEMBERS
    const lastScanByMember = new Map<string, Date>();
    allLogs.filter(l => l.status === "granted" && l.memberId).forEach(l => {
      const t = new Date(l.accessTime);
      const cur = lastScanByMember.get(l.memberId!);
      if (!cur || t > cur) lastScanByMember.set(l.memberId!, t);
    });
    const sevenDaysAgo = addDays(todayDate, -7);
    const next7 = isoDate(addDays(todayDate, 7));
    const atRiskMap = new Map<string, any>();
    allMembers.filter(m => m.status === "active").forEach(m => {
      const activeSub = allSubs.find(s => s.memberId === m.id && s.status === "active" && s.endDate >= today && !s.isTrialSession);
      if (!activeSub) return;
      const reasons: string[] = [];
      const lastScan = lastScanByMember.get(m.id);
      if (!lastScan) reasons.push("noScans");
      else if (lastScan < sevenDaysAgo) reasons.push("inactive7d");
      if (activeSub.endDate <= next7) reasons.push("expiringSoon");
      if (reasons.length > 0) {
        atRiskMap.set(m.id, {
          id: m.id,
          memberName: `${m.firstName} ${m.lastName}`,
          phone: m.phone || "",
          lastScan: lastScan ? isoDate(lastScan) : null,
          endDate: activeSub.endDate,
          reasons,
        });
      }
    });
    const atRiskMembers = Array.from(atRiskMap.values()).sort((a, b) => a.endDate.localeCompare(b.endDate)).slice(0, 50);

    // 4. TOP 20 VIP MEMBERS
    const memberSpending = new Map<string, { total: number; count: number; firstDate: string }>();
    allPayments.forEach(p => {
      const ex = memberSpending.get(p.memberId);
      const amount = parseFloat(p.amount);
      const d = normDate(p.date);
      if (ex) {
        ex.total += amount;
        ex.count += 1;
        if (d < ex.firstDate) ex.firstDate = d;
      } else {
        memberSpending.set(p.memberId, { total: amount, count: 1, firstDate: d });
      }
    });
    const vipMembers = Array.from(memberSpending.entries())
      .map(([memberId, data]) => {
        const m = allMembers.find(mm => mm.id === memberId);
        if (!m) return null;
        const renewals = allSubs.filter(s => s.memberId === memberId && s.isRenewal).length;
        return {
          id: memberId,
          memberName: `${m.firstName} ${m.lastName}`,
          phone: m.phone || "",
          totalSpent: Math.round(data.total),
          paymentCount: data.count,
          renewals,
          memberSince: data.firstDate,
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => b.totalSpent - a.totalSpent)
      .slice(0, 20);

    // 5. PACK PERFORMANCE
    const packPerformance = allPacks.map(pack => {
      const packSubs = allSubs.filter(s => s.packId === pack.id);
      const monthSubs = packSubs.filter(s => normDate(s.startDate) >= monthStart);
      const renewalsForPack = packSubs.filter(s => s.isRenewal).length;
      const totalRevenue = packSubs.reduce((sum, s) => sum + parseFloat(s.totalAmount), 0);
      const renewalRatePack = packSubs.length > 0 ? Math.round((renewalsForPack / packSubs.length) * 100) : 0;
      return {
        id: pack.id,
        name: pack.name,
        price: parseFloat(pack.price),
        durationDays: pack.durationDays,
        monthSold: monthSubs.length,
        totalSold: packSubs.length,
        totalRevenue: Math.round(totalRevenue),
        renewalRate: renewalRatePack,
      };
    }).sort((a, b) => b.totalRevenue - a.totalRevenue);

    // 6. P&L (last 12 months)
    const pnl: any[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const mk = isoDate(d).substring(0, 7);
      const mEnd = new Date(d); mEnd.setMonth(mEnd.getMonth() + 1); mEnd.setDate(0);
      const mEndStr = isoDate(mEnd);
      const mStart = mk + "-01";
      const inc = allPayments.filter(p => { const dd = normDate(p.date); return dd >= mStart && dd <= mEndStr; }).reduce((s, p) => s + parseFloat(p.amount), 0);
      const exp = allExpenses.filter(e => e.date >= mStart && e.date <= mEndStr).reduce((s, e) => s + parseFloat(e.amount), 0);
      pnl.push({
        month: mk,
        income: Math.round(inc),
        expenses: Math.round(exp),
        netProfit: Math.round(inc - exp),
        margin: inc > 0 ? Math.round(((inc - exp) / inc) * 100) : 0,
      });
    }

    // 7. PEAK HOURS HEATMAP (last 30 days)
    const heatmap: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
    const last30Date = addDays(todayDate, -30);
    allLogs.filter(l => l.status === "granted" && new Date(l.accessTime) >= last30Date).forEach(l => {
      const t = new Date(l.accessTime);
      const day = t.getDay() === 0 ? 6 : t.getDay() - 1;
      heatmap[day][t.getHours()] += 1;
    });

    // 8. CONVERSION FUNNEL (this month)
    const monthTrials = allSubs.filter(s => s.isTrialSession && normDate(s.startDate) >= monthStart);
    const trialMemberIds = new Set(monthTrials.map(t => t.memberId));
    const convertedTrials = Array.from(trialMemberIds).filter(memberId => {
      const trialDates = monthTrials.filter(t => t.memberId === memberId).map(t => t.startDate).sort();
      const earliestTrial = trialDates[0];
      return allSubs.some(s => s.memberId === memberId && !s.isTrialSession && normDate(s.startDate) >= earliestTrial);
    });
    const convertedCount = convertedTrials.length;
    const totalTrialMembers = trialMemberIds.size;
    const conversionRate = totalTrialMembers > 0 ? Math.round((convertedCount / totalTrialMembers) * 100) : 0;
    const unconvertedTrials = Array.from(trialMemberIds)
      .filter(id => !convertedTrials.includes(id))
      .map(id => {
        const m = allMembers.find(mm => mm.id === id);
        return m ? { id, memberName: `${m.firstName} ${m.lastName}`, phone: m.phone || "" } : null;
      })
      .filter(Boolean)
      .slice(0, 20);
    const avgPackPrice = allPacks.length > 0 ? allPacks.reduce((s, p) => s + parseFloat(p.price), 0) / allPacks.length : 200;
    const conversionFunnel = {
      totalTrials: monthTrials.length,
      uniqueTrialMembers: totalTrialMembers,
      converted: convertedCount,
      notConverted: totalTrialMembers - convertedCount,
      conversionRate,
      revenueLost: Math.round((totalTrialMembers - convertedCount) * avgPackPrice),
      unconvertedList: unconvertedTrials,
    };

    // 9. COHORT RETENTION (last 12 cohorts)
    const cohorts: any[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const mk = isoDate(d).substring(0, 7);
      const cohortMembers = allMembers.filter(m => normDate(m.registrationDate).startsWith(mk));
      if (cohortMembers.length === 0) continue;
      const checkRetention = (monthsLater: number) => {
        const checkDate = new Date(d);
        checkDate.setMonth(checkDate.getMonth() + monthsLater);
        if (checkDate > todayDate) return null;
        const checkStr = isoDate(checkDate);
        const stillActive = cohortMembers.filter(m => allSubs.some(s => s.memberId === m.id && !s.isTrialSession && s.startDate <= checkStr && s.endDate >= checkStr)).length;
        return Math.round((stillActive / cohortMembers.length) * 100);
      };
      cohorts.push({
        month: mk,
        size: cohortMembers.length,
        m1: checkRetention(1),
        m3: checkRetention(3),
        m6: checkRetention(6),
        m12: checkRetention(12),
      });
    }

    // EXPENSES BY CATEGORY (this month)
    const expByCat = new Map<string, number>();
    allExpenses.filter(e => e.date >= monthStart).forEach(e => {
      expByCat.set(e.category, (expByCat.get(e.category) || 0) + parseFloat(e.amount));
    });
    const expensesByCategory = Array.from(expByCat.entries()).map(([category, amount]) => ({ category, amount: Math.round(amount) })).sort((a, b) => b.amount - a.amount);

    return {
      generatedAt: new Date().toISOString(),
      period: { today, monthStart, prevMonthStart, prevMonthEnd },
      kpi,
      forecast,
      atRiskMembers,
      vipMembers,
      packPerformance,
      pnl,
      heatmap,
      conversionFunnel,
      cohorts,
      expensesByCategory,
    };
  }

  async getHikDevices(clubId: string) {
    return db.select().from(hikDevices).where(eq(hikDevices.clubId, clubId));
  }

  async getHikDevice(id: string) {
    const [device] = await db.select().from(hikDevices).where(eq(hikDevices.id, id));
    return device;
  }

  async createHikDevice(data: InsertHikDevice) {
    const [device] = await db.insert(hikDevices).values(data).returning();
    return device;
  }

  async updateHikDevice(id: string, data: Partial<InsertHikDevice>) {
    const [device] = await db.update(hikDevices).set(data).where(eq(hikDevices.id, id)).returning();
    return device;
  }

  async deleteHikDevice(id: string) {
    await db.delete(hikDevices).where(eq(hikDevices.id, id));
  }
}

export const storage = new DatabaseStorage();

// ORDER BY for the members list. "newest" (default) keeps the previous
// behaviour: highest member number first. Expiry sorts use the member's
// latest active, not-yet-expired subscription; members without one go last.
function memberSortOrder(sort: string | undefined, today: string) {
  const expiry = sql`(SELECT MAX(s.end_date) FROM subscriptions s
    WHERE s.member_id = ${members.id} AND s.status = 'active' AND s.end_date >= ${today})`;
  const fullName = sql`LOWER(${members.firstName} || ' ' || ${members.lastName})`;
  switch (sort) {
    case "oldest":
      return [asc(members.memberNumber)];
    case "name_asc":
      return [sql`${fullName} ASC`, desc(members.memberNumber)];
    case "name_desc":
      return [sql`${fullName} DESC`, desc(members.memberNumber)];
    case "expiry_asc":
      return [sql`${expiry} ASC NULLS LAST`, desc(members.memberNumber)];
    case "expiry_desc":
      return [sql`${expiry} DESC NULLS LAST`, desc(members.memberNumber)];
    default:
      return [desc(members.memberNumber)];
  }
}
