import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import QRCode from "qrcode";

const JWT_SECRET = process.env.SESSION_SECRET || "gymanager-secret-key";

function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  try {
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET) as { id: string; username: string };
    (req as any).user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
}

function generateAccessCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      const user = await storage.getUserByUsername(username);
      if (!user) return res.status(401).json({ message: "Invalid credentials" });

      const valid = await bcrypt.compare(password, user.password);
      if (!valid) return res.status(401).json({ message: "Invalid credentials" });

      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: "7d" });
      res.json({ token, user: { id: user.id, username: user.username } });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/clubs", authMiddleware, async (_req, res) => {
    try {
      const clubs = await storage.getClubs();
      res.json(clubs);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/clubs", authMiddleware, async (req, res) => {
    try {
      const club = await storage.createClub(req.body);
      res.json(club);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/clubs/:id", authMiddleware, async (req, res) => {
    try {
      const club = await storage.updateClub(req.params.id, req.body);
      res.json(club);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/clubs/:id", authMiddleware, async (req, res) => {
    try {
      await storage.deleteClub(req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/members", authMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const members = await storage.getMembers(clubId);
      res.json(members);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/members", authMiddleware, async (req, res) => {
    try {
      const data = { ...req.body };
      if (!data.accessCode) {
        let code: string;
        do {
          code = generateAccessCode();
        } while (await storage.getMemberByAccessCode(data.clubId, code));
        data.accessCode = code;
      } else {
        const existing = await storage.getMemberByAccessCode(data.clubId, data.accessCode);
        if (existing) return res.status(400).json({ message: "Access code already in use" });
      }
      const member = await storage.createMember(data);
      res.json(member);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/members/:id", authMiddleware, async (req, res) => {
    try {
      const member = await storage.updateMember(req.params.id, req.body);
      res.json(member);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/members/:id", authMiddleware, async (req, res) => {
    try {
      await storage.deleteMember(req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/members/qr/:code", async (req, res) => {
    try {
      const qr = await QRCode.toDataURL(req.params.code, { width: 300, margin: 2 });
      const img = Buffer.from(qr.split(",")[1], "base64");
      res.set("Content-Type", "image/png");
      res.send(img);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/subscriptions", authMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const subs = await storage.getSubscriptions(clubId);
      res.json(subs);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/subscriptions", authMiddleware, async (req, res) => {
    try {
      const sub = await storage.createSubscription(req.body);
      res.json(sub);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/payments", authMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const pays = await storage.getPayments(clubId);
      res.json(pays);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/payments", authMiddleware, async (req, res) => {
    try {
      const payment = await storage.createPayment(req.body);
      res.json(payment);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/expenses", authMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const exps = await storage.getExpenses(clubId);
      res.json(exps);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/expenses", authMiddleware, async (req, res) => {
    try {
      const expense = await storage.createExpense(req.body);
      res.json(expense);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/expenses/:id", authMiddleware, async (req, res) => {
    try {
      const expense = await storage.updateExpense(req.params.id, req.body);
      res.json(expense);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/expenses/:id", authMiddleware, async (req, res) => {
    try {
      await storage.deleteExpense(req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/access/check", async (req, res) => {
    try {
      const { access_code, club_id } = req.body;
      if (!access_code || !club_id) return res.status(400).json({ message: "access_code and club_id required" });

      const member = await storage.getMemberByAccessCode(club_id, access_code);
      if (!member || member.status !== "active") {
        await storage.createAccessLog({ clubId: club_id, memberId: member?.id || null, accessCode: access_code, status: "denied" });
        return res.json({ status: "ACCESS_DENIED", reason: member ? "Member inactive" : "Member not found" });
      }

      const sub = await storage.getActiveSubscription(member.id);
      if (!sub) {
        await storage.createAccessLog({ clubId: club_id, memberId: member.id, accessCode: access_code, status: "denied" });
        return res.json({ status: "ACCESS_DENIED", reason: "No active subscription" });
      }

      await storage.createAccessLog({ clubId: club_id, memberId: member.id, accessCode: access_code, status: "granted" });
      res.json({ status: "ACCESS_GRANTED", member: { id: member.id, name: `${member.firstName} ${member.lastName}` } });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/dashboard", authMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const stats = await storage.getDashboardStats(clubId);
      res.json(stats);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  return httpServer;
}
