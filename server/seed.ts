import bcrypt from "bcryptjs";
import { storage } from "./storage";
import { db } from "./db";
import { users } from "@shared/schema";
import { eq } from "drizzle-orm";

export async function seed() {
  const existing = await storage.getUserByUsername("admin");
  if (existing) {
    // Temporary production-only recovery path. The value is supplied through
    // Replit Secrets and is never logged or returned by the API. Remove the
    // secret after recovering access so later startups cannot reset a changed
    // password back to the temporary one.
    const recoveryPassword = process.env.ADMIN_RECOVERY_PASSWORD;
    if (process.env.NODE_ENV === "production" && recoveryPassword) {
      if (recoveryPassword.length < 12) {
        throw new Error("ADMIN_RECOVERY_PASSWORD must be at least 12 characters");
      }
      const alreadyApplied = await bcrypt.compare(recoveryPassword, existing.password);
      if (!alreadyApplied) {
        const password = await bcrypt.hash(recoveryPassword, 10);
        await storage.updateUser(existing.id, { password });
        console.log("Production admin password recovery applied.");
      }
    }
    return;
  }
  await seedAll();
}

async function seedAll() {
  const hashedPassword = await bcrypt.hash("admin123", 10);
  await storage.createUser({
    username: "admin",
    password: hashedPassword,
    displayName: "Admin",
    role: "admin",
    permissions: ["dashboard", "clubs", "members", "subscriptions", "payments", "expenses", "agents"],
  });

  const club1 = await storage.createClub({
    name: "Titan Gym Downtown",
    address: "123 Avenue Mohammed V, Casablanca",
    phone: "+212 522 123 456",
    email: "downtown@titangym.ma",
  });

  const club2 = await storage.createClub({
    name: "Titan Gym Maarif",
    address: "45 Rue Ibnou Sina, Maarif, Casablanca",
    phone: "+212 522 789 012",
    email: "maarif@titangym.ma",
  });

  await seedMembersAndData(club1.id, club2.id);
}

async function seedMembersAndData(club1Id: number, club2Id: number) {
  const today = new Date().toISOString().split("T")[0];
  const oneMonthAgo = new Date();
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
  const oneMonthAgoStr = oneMonthAgo.toISOString().split("T")[0];
  const inOneMonth = new Date();
  inOneMonth.setMonth(inOneMonth.getMonth() + 1);
  const inOneMonthStr = inOneMonth.toISOString().split("T")[0];
  const inThreeMonths = new Date();
  inThreeMonths.setMonth(inThreeMonths.getMonth() + 3);
  const inThreeMonthsStr = inThreeMonths.toISOString().split("T")[0];

  const m1 = await storage.createMember({
    clubId: club1Id, firstName: "Youssef", lastName: "Bennani",
    phone: "+212 661 111 111", cin: "BH123456",
    birthDate: "1995-03-15", registrationDate: oneMonthAgoStr,
    status: "active", accessCode: "YB001234",
  });

  const m2 = await storage.createMember({
    clubId: club1Id, firstName: "Fatima", lastName: "El Amrani",
    phone: "+212 662 222 222", cin: "BE789012",
    birthDate: "1998-07-22", registrationDate: oneMonthAgoStr,
    status: "active", accessCode: "FA005678",
  });

  const m3 = await storage.createMember({
    clubId: club1Id, firstName: "Omar", lastName: "Tazi",
    phone: "+212 663 333 333", cin: "BK345678",
    birthDate: "1990-11-10", registrationDate: today,
    status: "active", accessCode: "OT009012",
  });

  const m4 = await storage.createMember({
    clubId: club1Id, firstName: "Amina", lastName: "Chraibi",
    phone: "+212 664 444 444", cin: "BJ901234",
    birthDate: "2000-01-05", registrationDate: today,
    status: "inactive", accessCode: "AC003456",
  });

  const m5 = await storage.createMember({
    clubId: club2Id, firstName: "Karim", lastName: "Idrissi",
    phone: "+212 665 555 555", cin: "BL567890",
    birthDate: "1993-09-18", registrationDate: oneMonthAgoStr,
    status: "active", accessCode: "KI007890",
  });

  const sub1 = await storage.createSubscription({
    clubId: club1Id, memberId: m1.id, type: "monthly",
    startDate: oneMonthAgoStr, endDate: inOneMonthStr,
    totalAmount: "300", paidAmount: "0",
  });

  const sub2 = await storage.createSubscription({
    clubId: club1Id, memberId: m2.id, type: "3months",
    startDate: oneMonthAgoStr, endDate: inThreeMonthsStr,
    totalAmount: "800", paidAmount: "0",
  });

  const sub3 = await storage.createSubscription({
    clubId: club1Id, memberId: m3.id, type: "monthly",
    startDate: today, endDate: inOneMonthStr,
    totalAmount: "300", paidAmount: "0",
  });

  const sub4 = await storage.createSubscription({
    clubId: club2Id, memberId: m5.id, type: "yearly",
    startDate: oneMonthAgoStr, endDate: "2027-01-01",
    totalAmount: "2500", paidAmount: "0",
  });

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split("T")[0];
  const twoDaysAgo = new Date();
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
  const twoDaysAgoStr = twoDaysAgo.toISOString().split("T")[0];

  await storage.createPayment({
    clubId: club1Id, subscriptionId: sub1.id, memberId: m1.id,
    amount: "300", method: "cash", date: oneMonthAgoStr,
    reference: null, comment: "Full monthly payment",
  });

  await storage.createPayment({
    clubId: club1Id, subscriptionId: sub2.id, memberId: m2.id,
    amount: "300", method: "card", date: oneMonthAgoStr,
    reference: "TXN-001", comment: "First installment",
  });

  await storage.createPayment({
    clubId: club1Id, subscriptionId: sub2.id, memberId: m2.id,
    amount: "200", method: "cash", date: yesterdayStr,
    reference: null, comment: "Second installment",
  });

  await storage.createPayment({
    clubId: club1Id, subscriptionId: sub3.id, memberId: m3.id,
    amount: "300", method: "transfer", date: today,
    reference: "VIR-2024-01", comment: "Bank transfer",
  });

  await storage.createPayment({
    clubId: club2Id, subscriptionId: sub4.id, memberId: m5.id,
    amount: "1000", method: "check", date: oneMonthAgoStr,
    reference: "CHK-5500", comment: "First check",
  });

  await storage.createPayment({
    clubId: club2Id, subscriptionId: sub4.id, memberId: m5.id,
    amount: "1000", method: "cash", date: yesterdayStr,
    reference: null, comment: "Cash payment",
  });

  await storage.createExpense({
    clubId: club1Id, title: "Monthly Rent",
    category: "rent", amount: "8000", date: oneMonthAgoStr,
    description: "Downtown location monthly rent",
  });

  await storage.createExpense({
    clubId: club1Id, title: "Electricity Bill",
    category: "electricity", amount: "1200", date: yesterdayStr,
    description: "Monthly electricity",
  });

  await storage.createExpense({
    clubId: club1Id, title: "New Dumbbells Set",
    category: "equipment", amount: "3500", date: twoDaysAgoStr,
    description: "Set of rubber hex dumbbells 5-50kg",
  });

  await storage.createExpense({
    clubId: club1Id, title: "Trainer Salary - Ahmed",
    category: "salary", amount: "5000", date: oneMonthAgoStr,
    description: "Personal trainer monthly salary",
  });

  await storage.createExpense({
    clubId: club1Id, title: "AC Maintenance",
    category: "maintenance", amount: "800", date: today,
    description: "Annual air conditioning service",
  });

  await storage.createExpense({
    clubId: club2Id, title: "Monthly Rent",
    category: "rent", amount: "6000", date: oneMonthAgoStr,
    description: "Maarif location rent",
  });

  await storage.createAccessLog({ clubId: club1Id, memberId: m1.id, accessCode: "YB001234", status: "granted" });
  await storage.createAccessLog({ clubId: club1Id, memberId: m2.id, accessCode: "FA005678", status: "granted" });
  await storage.createAccessLog({ clubId: club1Id, memberId: null, accessCode: "INVALID1", status: "denied" });
  await storage.createAccessLog({ clubId: club1Id, memberId: m3.id, accessCode: "OT009012", status: "granted" });

  console.log("Seed data created successfully");
}
