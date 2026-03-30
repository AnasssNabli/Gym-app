import { db } from "./db";
import { eq, and, sql, gte, lte, desc, ne } from "drizzle-orm";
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
  getMember(id: string): Promise<Member | undefined>;
  getMemberByAccessCode(clubId: string, accessCode: string): Promise<Member | undefined>;
  createMember(member: InsertMember): Promise<Member>;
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
    for (const m of membersList) {
      const shouldBeActive = hasActiveSub.has(m.id);
      if (m.status === "active" && !shouldBeActive) {
        await db.update(members).set({ status: "inactive" }).where(eq(members.id, m.id));
        m.status = "inactive";
      } else if (m.status === "inactive" && shouldBeActive) {
        await db.update(members).set({ status: "active" }).where(eq(members.id, m.id));
        m.status = "active";
      }
    }
    return membersList.map(m => ({
      ...m,
      subscriptionEndDate: expirationMap.get(m.id) || null,
    }));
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
    const [created] = await db.insert(members).values(member).returning();
    return created;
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

    const shouldBeActive = activeSubs.length > 0;
    if (member.status === "active" && !shouldBeActive) {
      await db.update(members).set({ status: "inactive" }).where(eq(members.id, member.id));
      member.status = "inactive";
    } else if (member.status === "inactive" && shouldBeActive) {
      await db.update(members).set({ status: "active" }).where(eq(members.id, member.id));
      member.status = "active";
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
        balance: parseFloat(member.balance || "0"),
      },
    };
  }

  async getDashboardStats(clubId: string, dateParam?: string, dateFrom?: string, dateTo?: string) {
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

    return {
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
