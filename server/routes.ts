import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage, type IStorage } from "./storage";
import { createHikClient } from "./hikvision";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import express from "express";
import sharp from "sharp";
import { db, pool } from "./db";
import { photos } from "@shared/schema";
import { eq, sql } from "drizzle-orm";
import * as whatsapp from "./whatsapp";
import { registerWhatsApp } from "./wa";
import * as waConfig from "./wa/config";
import * as waAlerts from "./wa/alerts";

const JWT_SECRET = process.env.SESSION_SECRET || "gymanager-secret-key";

function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  try {
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    (req as any).user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
}

function adminMiddleware(req: Request, res: Response, next: NextFunction) {
  const user = (req as any).user;
  if (user.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
}

function permissionMiddleware(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user;
    if (user.role === "admin") return next();
    const perms: string[] = user.permissions || [];
    if (!perms.includes(permission)) {
      return res.status(403).json({ message: `Access denied: ${permission} permission required` });
    }
    next();
  };
}

async function generateAccessCode(clubId: string, storage: IStorage): Promise<string> {
  const members = await storage.getMembers(clubId);
  let maxNum = 100;
  for (const m of members) {
    const match = m.accessCode?.match(/^FC(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num >= maxNum) maxNum = num + 1;
    }
  }
  return `FC${maxNum}`;
}

async function ensurePhotosTable() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS photos (
      id varchar PRIMARY KEY,
      data bytea NOT NULL,
      content_type text NOT NULL DEFAULT 'image/jpeg',
      created_at timestamp DEFAULT now()
    )
  `);
}

function photoIdFromFilename(filename: string): string | null {
  const m = filename.match(/^([0-9a-fA-F-]{36})\.(jpg|jpeg|png|webp)$/);
  return m ? m[1].toLowerCase() : null;
}

async function savePhoto(id: string, data: Buffer, contentType: string) {
  await db.insert(photos).values({ id, data, contentType });
}

async function getPhoto(id: string) {
  const [row] = await db.select().from(photos).where(eq(photos.id, id));
  return row;
}

// Turn a member.photo value (a "/uploads/<id>.jpg" URL or a legacy base64
// data URL) into base64 for the Hikvision face API, which needs image bytes.
async function photoToBase64(photo: string | null | undefined): Promise<string | null> {
  if (!photo) return null;
  if (photo.startsWith("data:image")) return photo;
  const filename = photo.split("/").pop() || "";
  const id = photoIdFromFilename(filename);
  if (id) {
    const row = await getPhoto(id);
    if (row) return row.data.toString("base64");
  }
  try {
    const buf = await fs.readFile(path.join(process.cwd(), "uploads", path.basename(filename)));
    return buf.toString("base64");
  } catch {
    return null;
  }
}

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPEG, PNG, and WebP images are allowed"));
  },
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // Serve uploaded photos with aggressive long-lived caching. Filenames are
  // random uuids so they're effectively immutable — letting the browser cache
  // photos for a year removes massive repeat traffic.
  // Photos live in the `photos` table (see shared/schema.ts). The local
  // ./uploads folder is still checked as a fallback for files that happen to
  // exist on this instance, but nothing new is written there.
  const uploadsDir = path.join(process.cwd(), "uploads");
  await ensurePhotosTable();
  app.use(
    "/uploads",
    express.static(uploadsDir, {
      maxAge: "365d",
      immutable: true,
      etag: true,
      fallthrough: true,
    }),
  );
  app.get("/uploads/:filename", async (req, res) => {
    try {
      const id = photoIdFromFilename(req.params.filename);
      const photo = id ? await getPhoto(id) : undefined;
      if (!photo) return res.status(404).json({ message: "Photo not found" });
      res.set("Content-Type", photo.contentType);
      res.set("Cache-Control", "public, max-age=31536000, immutable");
      res.send(photo.data);
    } catch {
      res.status(500).json({ message: "Failed to load photo" });
    }
  });

  app.post("/api/upload", authMiddleware, (req, res, next) => {
    upload.single("photo")(req, res, (err: any) => {
      if (err) return res.status(400).json({ message: err.message || "Invalid upload" });
      next();
    });
  }, async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ message: "No file uploaded" });
      const compressed = await sharp(req.file.buffer)
        .rotate() // honour EXIF orientation from phone cameras
        .resize(300, 300, { fit: "cover" })
        .jpeg({ quality: 80 })
        .toBuffer();
      const id = crypto.randomUUID();
      await savePhoto(id, compressed, "image/jpeg");
      res.json({ url: `/uploads/${id}.jpg` });
    } catch (err) {
      console.error("Photo upload failed:", err);
      res.status(500).json({ message: "Failed to process image" });
    }
  });

  // ---------- WhatsApp notifications (MCPUnified) ----------
  await whatsapp.ensureWhatsappSchema();
  await waConfig.loadWaConfig();
  whatsapp.startScheduler();

  // WhatsApp admin (chats, templates, AI agent, campaigns) from mcpunified-whatsapp, with MCPUnified as provider.
  await registerWhatsApp(app);

  // Daily trigger for an external scheduler, so reminders go out even when the
  // autoscale deployment is asleep. Call with header "x-cron-secret: <CRON_SECRET>".
  app.post("/api/whatsapp/cron", async (req, res) => {
    const secret = process.env.CRON_SECRET;
    const given = req.get("x-cron-secret") || (req.query.secret as string) || "";
    if (!secret || given.length !== secret.length ||
        !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
      return res.sendStatus(401);
    }
    try {
      res.json({ ok: true, results: await whatsapp.runDaily() });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/whatsapp/settings", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      res.json({
        configured: whatsapp.isConfigured(),
        webhookConfigured: !!waConfig.waWebhookSecret(),
        connection: { ...waConfig.waConnectionInfo(), webhook: await waConfig.webhookDiagnostics() },
        clubAllowed: waConfig.waClubAllowed(clubId),
        numberClubName: waConfig.waClubId()
          ? ((await pool.query("SELECT name FROM clubs WHERE id = $1", [waConfig.waClubId()])).rows[0]?.name ?? null)
          : null,
        cronConfigured: !!process.env.CRON_SECRET,
        templates: whatsapp.TEMPLATES,
        settings: await whatsapp.getSettings(clubId),
      });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // Connection to MCPUnified, set from the app. Secrets are write-only: the answer only says whether they're set.
  app.put("/api/whatsapp/connection", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const body = req.body || {};
      const str = (v: unknown) => (typeof v === "string" ? v : undefined);
      const apiKey = str(body.apiKey), webhookSecret = str(body.webhookSecret);
      // Reserve the number for one club ("" = no reservation).
      const clubId = str(body.clubId);
      if (clubId?.trim() && !(await pool.query("SELECT 1 FROM clubs WHERE id = $1", [clubId.trim()])).rows.length) {
        return res.status(400).json({ message: "Club introuvable" });
      }
      let publicOrigin = str(body.publicOrigin);
      let alertPhone = str(body.alertPhone);
      if (alertPhone?.trim()) {
        alertPhone = alertPhone.replace(/\D/g, "");
        if (alertPhone.startsWith("0") && alertPhone.length === 10) alertPhone = "212" + alertPhone.slice(1); // 06… → 2126…
        if (!/^\d{10,15}$/.test(alertPhone)) return res.status(400).json({ message: "Numéro invalide (ex. 212612345678)" });
      }
      // Only a key MCPUnified clearly refuses is rejected; if the check can't be done, the key is saved anyway
      // and the reason is shown (sends would hit the same problem, so it's worth knowing).
      let warning: string | undefined;
      if (apiKey?.trim()) {
        const check = await waConfig.checkApiKey(apiKey.trim());
        if (check.result === "refused") return res.status(400).json({ message: "Clé API refusée par MCPUnified. Vérifiez-la dans MCPUnified → Settings." });
        if (check.result === "unreachable") warning = `Enregistrée, mais le serveur n'arrive pas à joindre mcpunified.com : ${check.detail}`;
      }
      if (publicOrigin?.trim()) {
        try {
          const u = new URL(publicOrigin.trim());
          if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
          publicOrigin = u.origin;
        } catch { return res.status(400).json({ message: "Adresse de l'application invalide (ex. https://gym.exemple.com)" }); }
      }
      await waConfig.saveWaConfig({ api_key: apiKey, webhook_secret: webhookSecret, public_origin: publicOrigin, club_id: clubId, alert_phone: alertPhone });
      res.json({ ...waConfig.waConnectionInfo(), warning });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // "Relancer tous les anciens membres": the win-back message to every member whose subscription has ended.
  const winbackGuard = (clubId: string | undefined, res: Response) => {
    if (!clubId) { res.status(400).json({ message: "clubId required" }); return false; }
    if (!whatsapp.isConfigured()) { res.status(400).json({ message: "WhatsApp n'est pas connecté." }); return false; }
    if (!waConfig.waClubAllowed(clubId)) { res.status(403).json({ message: "Ce numéro WhatsApp est réservé à un autre club." }); return false; }
    return true;
  };
  app.get("/api/whatsapp/winback-all", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!winbackGuard(clubId, res)) return;
      res.json(await whatsapp.winbackAllPreview(clubId));
    } catch (err: any) { res.status(500).json({ message: err.message }); }
  });
  app.post("/api/whatsapp/winback-all", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const clubId = req.body?.clubId as string;
      if (!winbackGuard(clubId, res)) return;
      res.json(await whatsapp.winbackAll(clubId));
    } catch (err: any) { res.status(500).json({ message: err.message }); }
  });

  // Sends a test alert to the owner's WhatsApp number.
  app.post("/api/whatsapp/alert-test", authMiddleware, adminMiddleware, async (_req, res) => {
    try {
      const to = waConfig.waAlertPhone();
      if (!to) return res.status(400).json({ message: "Enregistrez d'abord votre numéro WhatsApp d'alerte." });
      await waAlerts.sendTestAlert(to);
      res.json({ ok: true, to });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.put("/api/whatsapp/settings", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { clubId, ...patch } = req.body || {};
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      if (patch.enabled === true && !waConfig.waClubAllowed(clubId)) return res.status(403).json({ message: "Ce numéro WhatsApp est réservé à un autre club." });
      res.json(await whatsapp.updateSettings(clubId, patch));
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // Per member: the automatic messages sent through the WhatsApp API (count, last one, its delivery status), for the
  // API icon next to the manual wa.me icon on the Credits / Expired / Birthdays pages.
  app.get("/api/whatsapp/member-stats", authMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const { rows } = await pool.query(`
        SELECT x.*, d.status AS delivery
          FROM (
            SELECT member_id,
                   COUNT(*) FILTER (WHERE status IN ('sent', 'delivered', 'read'))::int AS sent,
                   COUNT(*) FILTER (WHERE status IN ('failed', 'no_template'))::int AS failed,
                   (ARRAY_AGG(type ORDER BY updated_at DESC))[1] AS last_type,
                   (ARRAY_AGG(status ORDER BY updated_at DESC))[1] AS last_status,
                   (ARRAY_AGG(phone ORDER BY updated_at DESC))[1] AS last_phone,
                   MAX(updated_at) AS last_at
              FROM whatsapp_messages
             WHERE club_id = $1 AND member_id IS NOT NULL AND type <> 'test'
             GROUP BY member_id) x
          -- Delivery / read receipts arrive through the webhook into wa_local_messages (same phone, sent just then).
          LEFT JOIN LATERAL (
            SELECT status FROM wa_local_messages l
             WHERE l.direction = 'out' AND l.phone = x.last_phone AND x.last_status = 'sent'
               AND l.at BETWEEN x.last_at - interval '2 minutes' AND x.last_at + interval '2 minutes'
             ORDER BY l.at DESC LIMIT 1) d ON true`, [clubId]);
      const out: Record<string, unknown> = {};
      for (const r of rows) {
        out[r.member_id] = {
          sent: r.sent, failed: r.failed, lastType: r.last_type, lastAt: r.last_at,
          lastStatus: r.last_status === "sent" && ["delivered", "read", "failed"].includes(r.delivery) ? r.delivery : r.last_status,
        };
      }
      res.json(out);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/whatsapp/messages", authMiddleware, permissionMiddleware("whatsapp"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      res.json(await whatsapp.listMessages(clubId, {
        limit: parseInt(req.query.limit as string, 10) || 100,
        from: (req.query.from as string) || undefined,
        to: (req.query.to as string) || undefined,
      }));
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/whatsapp/run-now", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { clubId } = req.body || {};
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      if (!whatsapp.isConfigured()) return res.status(400).json({ message: "WhatsApp n'est pas connecté : ajoutez la clé API MCPUnified dans Connexion WhatsApp." });
      if (!waConfig.waClubAllowed(clubId)) return res.status(403).json({ message: "Ce numéro WhatsApp est réservé à un autre club." });
      const results = await whatsapp.runDaily({ force: true, clubId });
      if (!results.length) return res.status(400).json({ message: "WhatsApp is disabled for this club" });
      // Also send again the welcome / renewal messages that failed.
      const retried = await whatsapp.retrySubscriptionMessages({ clubId, force: true });
      const r = results[0];
      // Why the ones that failed just now failed (WhatsApp's words), most frequent first.
      const reasons = (await pool.query(
        `SELECT error, count(*)::int AS n FROM whatsapp_messages
          WHERE club_id = $1 AND status = 'failed' AND updated_at > now() - interval '10 minutes'
          GROUP BY error ORDER BY n DESC LIMIT 3`, [clubId])).rows;
      res.json({
        ...r, sent: r.sent + retried.sent, failed: r.failed + retried.failed,
        skipped: r.skipped + retried.skipped, waiting: r.waiting + retried.waiting, reasons,
      });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/whatsapp/test", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { clubId, phone } = req.body || {};
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      if (!whatsapp.isConfigured()) return res.status(400).json({ message: "WhatsApp n'est pas connecté : ajoutez la clé API MCPUnified dans Connexion WhatsApp." });
      if (!waConfig.waClubAllowed(clubId)) return res.status(403).json({ message: "Ce numéro WhatsApp est réservé à un autre club." });
      const to = whatsapp.normalizePhone(phone);
      if (!to) return res.status(400).json({ message: "Invalid phone number" });
      const result = await whatsapp.sendTemplate({
        clubId, type: "test", phone: to, params: ["Test", "GyManager", "01/01/2027", "01/02/2027", "Test", "GyManager", "01/01/2027", "01/02/2027"],
        dedupeKey: `test:${crypto.randomUUID()}`,
      });
      const [last] = await whatsapp.listMessages(clubId, { limit: 1 });
      res.status(result === "sent" ? 200 : 502).json({ result, error: last?.error ?? null });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      const user = await storage.getUserByUsername(username);
      if (!user) return res.status(401).json({ message: "Invalid credentials" });

      const valid = await bcrypt.compare(password, user.password);
      if (!valid) return res.status(401).json({ message: "Invalid credentials" });

      const token = jwt.sign(
        { id: user.id, username: user.username, role: user.role, permissions: user.permissions || [], displayName: user.displayName, clubId: user.clubId || null },
        JWT_SECRET,
        { expiresIn: "7d" }
      );
      res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          permissions: user.permissions || [],
          displayName: user.displayName,
          clubId: user.clubId || null,
        }
      });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/agents", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string | undefined;
      const allUsers = await storage.getUsers(clubId);
      const safeUsers = allUsers.map(({ password, ...rest }) => rest);
      res.json(safeUsers);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/agents", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { username, password, displayName, role, permissions, clubId } = req.body;
      if (!username || !password) return res.status(400).json({ message: "Username and password required" });

      const existing = await storage.getUserByUsername(username);
      if (existing) return res.status(400).json({ message: "Username already exists" });

      const hashedPassword = await bcrypt.hash(password, 10);
      const user = await storage.createUser({
        username,
        password: hashedPassword,
        displayName: displayName || username,
        role: role || "agent",
        permissions: permissions || [],
        clubId: clubId || null,
      });

      const { password: _, ...safeUser } = user;
      res.json(safeUser);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/agents/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { password, ...data } = req.body;
      const updateData: any = { ...data };

      if (password) {
        updateData.password = await bcrypt.hash(password, 10);
      }

      const user = await storage.updateUser(req.params.id, updateData);
      const { password: _, ...safeUser } = user;
      res.json(safeUser);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/agents/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const user = await storage.getUser(req.params.id);
      if (user?.role === "admin") {
        const allUsers = await storage.getUsers();
        const adminCount = allUsers.filter(u => u.role === "admin").length;
        if (adminCount <= 1) return res.status(400).json({ message: "Cannot delete the last admin" });
      }
      await storage.deleteUser(req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/clubs", authMiddleware, async (req, res) => {
    try {
      const user = (req as any).user;
      if (user.role === "admin") {
        const clubs = await storage.getClubs();
        return res.json(clubs);
      }
      if (user.clubId) {
        const club = await storage.getClub(user.clubId);
        return res.json(club ? [club] : []);
      }
      const clubs = await storage.getClubs();
      res.json(clubs);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/clubs", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const club = await storage.createClub(req.body);
      res.json(club);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/clubs/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const club = await storage.updateClub(req.params.id, req.body);
      res.json(club);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/clubs/:id", authMiddleware, adminMiddleware, async (req, res) => {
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
      // Paginated mode: when `page` is present, return only that page
      // (filtered + paged in SQL). Legacy full-array mode kept for other callers.
      if (req.query.page !== undefined) {
        const page = parseInt(req.query.page as string, 10) || 1;
        const limit = parseInt(req.query.limit as string, 10) || 24;
        const data = await storage.getMembersPaginated(clubId, {
          page,
          limit,
          search: (req.query.search as string) || undefined,
          status: (req.query.status as string) || undefined,
          gender: (req.query.gender as string) || undefined,
          sort: (req.query.sort as string) || undefined,
        });
        return res.json(data);
      }
      const members = await storage.getMembers(clubId);
      res.json(members);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/members/:id/profile", authMiddleware, permissionMiddleware("members"), async (req, res) => {
    try {
      const profile = await storage.getMemberProfile(req.params.id);
      if (!profile) return res.status(404).json({ message: "Member not found" });
      res.json(profile);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/members", authMiddleware, permissionMiddleware("members"), async (req, res) => {
    try {
      const data = { ...req.body };
      if (!data.accessCode) {
        data.accessCode = await generateAccessCode(data.clubId, storage);
      } else {
        const existing = await storage.getMemberByAccessCode(data.clubId, data.accessCode);
        if (existing) return res.status(400).json({ message: "Access code already in use" });
      }
      const allMembers = await storage.getMembers(data.clubId);
      const fullName = `${(data.firstName || "").trim().toLowerCase()} ${(data.lastName || "").trim().toLowerCase()}`;
      const duplicateByName = allMembers.find(m =>
        `${m.firstName.trim().toLowerCase()} ${m.lastName.trim().toLowerCase()}` === fullName
      );
      if (duplicateByName) {
        return res.status(400).json({ message: `A member with the name "${data.firstName} ${data.lastName}" already exists` });
      }
      if (data.phone && data.phone.trim()) {
        const cleanPhone = data.phone.replace(/[\s\-\(\)]/g, "");
        const duplicateByPhone = allMembers.find(m => {
          if (!m.phone) return false;
          return m.phone.replace(/[\s\-\(\)]/g, "") === cleanPhone;
        });
        if (duplicateByPhone) {
          return res.status(400).json({ message: `A member with the phone number "${data.phone}" already exists (${duplicateByPhone.firstName} ${duplicateByPhone.lastName})` });
        }
      }
      if (data.cin && data.cin.trim()) {
        const duplicateByCin = allMembers.find(m =>
          m.cin && m.cin.trim().toLowerCase() === data.cin.trim().toLowerCase()
        );
        if (duplicateByCin) {
          return res.status(400).json({ message: `A member with CIN "${data.cin}" already exists (${duplicateByCin.firstName} ${duplicateByCin.lastName})` });
        }
      }
      const member = await storage.createMember(data);
      res.json(member);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/members/:id", authMiddleware, permissionMiddleware("members"), async (req, res) => {
    try {
      const updateData = { ...req.body };
      if (updateData.status === "inactive") {
        const memberId = req.params.id;
        const clubId = updateData.clubId;
        if (clubId) {
          const subs = await storage.getSubscriptions(clubId);
          const today = new Date().toISOString().split("T")[0];
          const hasActiveSub = subs.some(s => s.memberId === memberId && s.status === "active" && s.endDate >= today);
          if (hasActiveSub) {
            updateData.status = "active";
          }
        }
      }
      const member = await storage.updateMember(req.params.id, updateData);
      res.json(member);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/members/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      await storage.deleteMember(req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/members/birthdays", authMiddleware, permissionMiddleware("members"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      const filter = (req.query.filter as string) || "today";
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const validFilters = ["today", "week", "month"];
      if (!validFilters.includes(filter)) return res.status(400).json({ message: "Invalid filter" });
      const result = await storage.getBirthdayMembers(clubId, filter as "today" | "week" | "month");
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/members/expired", authMiddleware, permissionMiddleware("members"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const allMembers = await storage.getMembers(clubId);
      const allSubs = await storage.getSubscriptions(clubId);
      const today = new Date().toISOString().split("T")[0];
      const soon = new Date();
      soon.setDate(soon.getDate() + 7);
      const soonStr = soon.toISOString().split("T")[0];

      const activeSubs = allSubs.filter(s => s.status === "active" || s.status === "expired");
      const memberLastSub = new Map<string, { endDate: string; type: string }>();
      for (const s of activeSubs) {
        const existing = memberLastSub.get(s.memberId);
        if (!existing || s.endDate > existing.endDate) {
          memberLastSub.set(s.memberId, { endDate: s.endDate, type: s.type });
        }
      }

      const hasActiveSub = new Set<string>();
      for (const s of allSubs) {
        if (s.status === "active" && s.endDate >= today) {
          hasActiveSub.add(s.memberId);
        }
      }

      const expired: any[] = [];
      const soonExpiring: any[] = [];

      for (const m of allMembers) {
        if (hasActiveSub.has(m.id)) {
          const sub = memberLastSub.get(m.id);
          if (sub && sub.endDate >= today && sub.endDate <= soonStr) {
            soonExpiring.push({
              id: m.id, firstName: m.firstName, lastName: m.lastName,
              photo: m.photo, phone: m.phone, endDate: sub.endDate, type: sub.type,
              waSentCount: m.waSentCount || 0,
            });
          }
          continue;
        }
        const sub = memberLastSub.get(m.id);
        if (!sub) continue;
        if (sub.endDate < today) {
          expired.push({
            id: m.id, firstName: m.firstName, lastName: m.lastName,
            photo: m.photo, phone: m.phone, endDate: sub.endDate, type: sub.type,
            waSentCount: m.waSentCount || 0,
          });
        }
      }

      expired.sort((a, b) => b.endDate.localeCompare(a.endDate));
      soonExpiring.sort((a, b) => a.endDate.localeCompare(b.endDate));

      res.json({ expired, soonExpiring });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/referrals", authMiddleware, permissionMiddleware("members"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const list = await storage.getReferrals(clubId);
      const leaderboard = await storage.getReferralLeaderboard(clubId);
      res.json({ list, leaderboard });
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

  app.get("/api/subscriptions", authMiddleware, permissionMiddleware("subscriptions"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const subs = await storage.getSubscriptions(clubId);
      res.json(subs);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/subscriptions", authMiddleware, permissionMiddleware("subscriptions"), async (req, res) => {
    try {
      const isTrialSession = req.body.isTrialSession === true || req.body.isTrialSession === "true";
      if (!isTrialSession && !req.body.packId) {
        return res.status(400).json({ message: "Un forfait est obligatoire pour créer un abonnement. Veuillez sélectionner un forfait." });
      }
      const paidAmount = parseFloat(req.body.paidAmount || "0");
      const subData = { ...req.body, paidAmount: "0" };
      const sub = await storage.createSubscription(subData);
      storage.invalidateDashboardCache(sub.clubId);
      const memberId = sub.memberId || req.body.memberId;
      if (memberId) {
        await storage.updateMember(memberId, { status: "active" });
      }
      if (paidAmount >= 0 && sub.id && sub.memberId && sub.clubId) {
        await storage.createPayment({
          clubId: sub.clubId,
          subscriptionId: sub.id,
          memberId: sub.memberId,
          amount: paidAmount.toFixed(2),
          method: req.body.paymentMethod || "cash",
          reference: "",
          comment: "Auto-created with subscription",
          date: new Date().toISOString().split("T")[0],
        });
      }
      let referralReward = null;
      if (!isTrialSession && sub.memberId) {
        try {
          referralReward = await storage.applyReferralReward(sub.memberId);
        } catch (e) {
          console.error("Referral reward error:", e);
        }
      }
      res.json({ ...sub, referralReward });
      // WhatsApp: welcome with the club rules (first subscription) or renewal, with the dates. No-op unless enabled.
      if (sub.memberId) void whatsapp.onSubscriptionCreated({ ...sub, memberId: sub.memberId });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/subscriptions/:id", authMiddleware, permissionMiddleware("subscriptions"), async (req, res) => {
    try {
      const user = (req as any).user;
      if (user.role !== "admin") return res.status(403).json({ message: "Only admins can edit subscriptions" });
      const { paidAmount, paymentMethod, ...updateData } = req.body;
      const updated = await storage.updateSubscription(req.params.id, updateData);
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/subscriptions/:id", authMiddleware, permissionMiddleware("subscriptions"), async (req, res) => {
    try {
      const user = (req as any).user;
      if (user.role !== "admin") return res.status(403).json({ message: "Only admins can delete subscriptions" });
      await storage.deleteSubscription(req.params.id);
      storage.invalidateDashboardCache();
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/payments", authMiddleware, permissionMiddleware("payments"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const pays = await storage.getPayments(clubId);
      res.json(pays);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/payments", authMiddleware, permissionMiddleware("payments"), async (req, res) => {
    try {
      const paymentData = { ...req.body };
      if (paymentData.date && paymentData.date.includes("T")) {
        paymentData.date = paymentData.date.split("T")[0];
      }
      const payment = await storage.createPayment(paymentData);
      storage.invalidateDashboardCache(payment.clubId);
      res.json(payment);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // Settle (part of) a member's remaining credit. Each settlement is its own
  // payment row dated the day it is cashed, spread over the member's unpaid
  // subscriptions oldest first, so the money shows up on the right day.
  app.post("/api/members/:id/settle-credit", authMiddleware, permissionMiddleware("payments"), async (req, res) => {
    try {
      const { clubId, method, comment, reference } = req.body || {};
      const amount = Math.round(parseFloat(req.body?.amount) * 100) / 100;
      const date = String(req.body?.date || new Date().toISOString()).split("T")[0];
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ message: "Montant invalide" });
      if (!["cash", "card", "transfer", "check"].includes(method || "cash")) return res.status(400).json({ message: "Méthode invalide" });

      const member = await storage.getMember(req.params.id as string);
      if (!member || member.clubId !== clubId) return res.status(404).json({ message: "Membre introuvable" });

      const open = (await storage.getMemberSubscriptions(member.id))
        .filter(s => s.clubId === clubId)
        .map(s => ({ s, credit: Math.round((parseFloat(s.totalAmount) - parseFloat(s.paidAmount)) * 100) / 100 }))
        .filter(x => x.credit > 0)
        .sort((a, b) => a.s.startDate.localeCompare(b.s.startDate));
      const totalCredit = Math.round(open.reduce((n, x) => n + x.credit, 0) * 100) / 100;
      if (totalCredit <= 0) return res.status(400).json({ message: "Ce membre n'a pas de crédit" });
      if (amount > totalCredit) return res.status(400).json({ message: `Le montant dépasse le crédit restant (${totalCredit.toFixed(2)} MAD)` });

      let left = amount;
      const created = [];
      for (const { s, credit } of open) {
        if (left <= 0) break;
        const part = Math.min(left, credit);
        created.push(await storage.createPayment({
          clubId,
          subscriptionId: s.id,
          memberId: member.id,
          amount: part.toFixed(2),
          method: method || "cash",
          reference: reference || null,
          comment: comment || "Règlement du crédit",
          date,
        } as any));
        left = Math.round((left - part) * 100) / 100;
      }
      storage.invalidateDashboardCache(clubId);
      res.json({ payments: created, remaining: Math.round((totalCredit - amount) * 100) / 100 });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/expenses", authMiddleware, permissionMiddleware("expenses"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const exps = await storage.getExpenses(clubId);
      res.json(exps);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/expenses", authMiddleware, permissionMiddleware("expenses"), async (req, res) => {
    try {
      const expense = await storage.createExpense(req.body);
      storage.invalidateDashboardCache(expense.clubId);
      res.json(expense);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/expenses/:id", authMiddleware, permissionMiddleware("expenses"), async (req, res) => {
    try {
      const expense = await storage.updateExpense(req.params.id, req.body);
      res.json(expense);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/expenses/:id", authMiddleware, permissionMiddleware("expenses"), async (req, res) => {
    try {
      await storage.deleteExpense(req.params.id);
      storage.invalidateDashboardCache();
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/fixed-expenses", authMiddleware, permissionMiddleware("expenses"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const items = await storage.getFixedExpenses(clubId);
      res.json(items);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/fixed-expenses", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const item = await storage.createFixedExpense(req.body);
      res.json(item);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/fixed-expenses/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const item = await storage.updateFixedExpense(req.params.id, req.body);
      res.json(item);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/fixed-expenses/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      await storage.deleteFixedExpense(req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/fixed-expenses/apply", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { clubId, date } = req.body;
      if (!clubId || !date) return res.status(400).json({ message: "clubId and date required" });
      const fixedItems = await storage.getFixedExpenses(clubId);
      const activeItems = fixedItems.filter(f => f.isActive);
      const created: any[] = [];
      for (const item of activeItems) {
        const expense = await storage.createExpense({
          clubId,
          title: item.title,
          category: item.category,
          amount: item.amount,
          date,
          description: item.description || undefined,
        });
        created.push(expense);
      }
      res.json({ count: created.length, expenses: created });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/packs", authMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const packsList = await storage.getPacks(clubId);
      res.json(packsList);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/packs", authMiddleware, async (req, res) => {
    try {
      const user = (req as any).user;
      if (user.role !== "admin") return res.status(403).json({ message: "Only admins can manage packs" });
      const pack = await storage.createPack(req.body);
      res.json(pack);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/packs/:id", authMiddleware, async (req, res) => {
    try {
      const user = (req as any).user;
      if (user.role !== "admin") return res.status(403).json({ message: "Only admins can manage packs" });
      const pack = await storage.updatePack(req.params.id, req.body);
      res.json(pack);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/packs/:id", authMiddleware, async (req, res) => {
    try {
      const user = (req as any).user;
      if (user.role !== "admin") return res.status(403).json({ message: "Only admins can manage packs" });
      await storage.deletePack(req.params.id);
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

  app.get("/api/dashboard", authMiddleware, permissionMiddleware("dashboard"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      const date = req.query.date as string | undefined;
      const dateFrom = req.query.dateFrom as string | undefined;
      const dateTo = req.query.dateTo as string | undefined;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const stats = await storage.getDashboardStats(clubId, date, dateFrom, dateTo);
      res.json(stats);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/analytics", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const data = await storage.getAnalytics(clubId);
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/reports/gender", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      const from = (req.query.from as string) || undefined;
      const to = (req.query.to as string) || undefined;
      if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
        return res.status(400).json({ message: "Invalid date format, expected YYYY-MM-DD" });
      }
      if (from && to && from > to) {
        return res.status(400).json({ message: "'from' must be before 'to'" });
      }
      const data = await storage.getGenderReport(clubId, from, to);
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/closures", authMiddleware, permissionMiddleware("closures"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const closures = await storage.getDailyClosures(clubId);
      res.json(closures);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/closures/data", authMiddleware, permissionMiddleware("closures"), async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      const dateFrom = req.query.dateFrom as string || req.query.date as string;
      const dateTo = req.query.dateTo as string || dateFrom;
      if (!clubId || !dateFrom) return res.status(400).json({ message: "clubId and dateFrom required" });
      const data = await storage.getClosureData(clubId, dateFrom, dateTo);
      const existing = await storage.getDailyClosureByRange(clubId, dateFrom, dateTo);
      res.json({ ...data, existingClosure: existing || null });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/closures", authMiddleware, permissionMiddleware("closures"), async (req, res) => {
    try {
      const user = (req as any).user;
      const data = {
        ...req.body,
        closedBy: user.id,
        status: "closed" as const,
        closedAt: new Date(),
      };
      const dateTo = data.dateEnd || data.date;
      const existing = await storage.getDailyClosureByRange(data.clubId, data.date, dateTo);
      if (existing) {
        const updated = await storage.updateDailyClosure(existing.id, data);
        return res.json(updated);
      }
      const closure = await storage.createDailyClosure(data);
      res.json(closure);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // ─── Hikvision Device Management ───────────────────────────────────────────

  app.get("/api/hik/devices", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const devices = await storage.getHikDevices(clubId);
      res.json(devices.map(d => ({ ...d, password: "••••••" })));
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/hik/devices", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const device = await storage.createHikDevice(req.body);
      res.json({ ...device, password: "••••••" });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/hik/devices/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const device = await storage.updateHikDevice(req.params.id, req.body);
      res.json({ ...device, password: "••••••" });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/hik/devices/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      await storage.deleteHikDevice(req.params.id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/hik/devices/:id/test", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const device = await storage.getHikDevice(req.params.id);
      if (!device) return res.status(404).json({ message: "Device not found" });
      const client = createHikClient({ ...device, port: device.port ?? 80 });
      const result = await client.testConnection();
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/hik/devices/:id/sync", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const device = await storage.getHikDevice(req.params.id);
      if (!device) return res.status(404).json({ message: "Device not found" });
      const client = createHikClient({ ...device, port: device.port ?? 80 });

      const allMembers = await storage.getMembers(device.clubId);
      const allSubs = await storage.getSubscriptions(device.clubId);
      const today = new Date().toISOString().split("T")[0];

      const activeMemberSubs = new Map<string, string>();
      for (const sub of allSubs) {
        if (sub.status === "active" && sub.endDate >= today) {
          const existing = activeMemberSubs.get(sub.memberId);
          if (!existing || sub.endDate > existing) {
            activeMemberSubs.set(sub.memberId, sub.endDate);
          }
        }
      }

      let added = 0, removed = 0, faceUploaded = 0, errors = 0;

      for (const member of allMembers) {
        const employeeNo = String(member.memberNumber);
        const subEndDate = activeMemberSubs.get(member.id);

        if (subEndDate) {
          const addRes = await client.addUser(
            employeeNo,
            `${member.firstName} ${member.lastName}`,
            member.registrationDate,
            subEndDate
          );
          if (addRes.ok) {
            added++;
            const memberPhoto = await photoToBase64(member.photo);
            if (memberPhoto) {
              const faceRes = await client.uploadFace(employeeNo, memberPhoto);
              if (faceRes.ok) faceUploaded++;
            }
          } else {
            errors++;
          }
        } else {
          const exists = await client.userExists(employeeNo);
          if (exists) {
            const delRes = await client.deleteUser(employeeNo);
            if (delRes.ok) removed++;
          }
        }
      }

      res.json({ ok: true, added, removed, faceUploaded, errors });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/hik/members/:memberId/enroll", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { deviceId, facePhoto } = req.body;
      const device = await storage.getHikDevice(deviceId);
      if (!device) return res.status(404).json({ message: "Device not found" });

      const member = await storage.getMember(req.params.memberId);
      if (!member) return res.status(404).json({ message: "Member not found" });

      const client = createHikClient({ ...device, port: device.port ?? 80 });
      const employeeNo = String(member.memberNumber);

      const allSubs = await storage.getMemberSubscriptions(member.id);
      const today = new Date().toISOString().split("T")[0];
      const activeSub = allSubs.find(s => s.status === "active" && s.endDate >= today);

      const beginTime = member.registrationDate || today;
      const endTime = activeSub ? activeSub.endDate : today;

      const addRes = await client.addUser(employeeNo, `${member.firstName} ${member.lastName}`, beginTime, endTime);
      if (!addRes.ok) return res.status(400).json({ message: addRes.message });

      // Use provided facePhoto (captured via webcam), then fall back to profile photo
      const photoToUpload = facePhoto || (await photoToBase64(member.photo));
      let faceResult = { ok: false, message: "No photo provided" };
      if (photoToUpload) {
        faceResult = await client.uploadFace(employeeNo, photoToUpload);
      }

      res.json({ ok: true, user: addRes.message, face: faceResult.message, faceOk: faceResult.ok });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/hik/members/:memberId/revoke", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { deviceId } = req.body;
      const device = await storage.getHikDevice(deviceId);
      if (!device) return res.status(404).json({ message: "Device not found" });

      const member = await storage.getMember(req.params.memberId);
      if (!member) return res.status(404).json({ message: "Member not found" });

      const client = createHikClient({ ...device, port: device.port ?? 80 });
      const result = await client.deleteUser(String(member.memberNumber));
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/hik/devices/:id/snapshot", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const device = await storage.getHikDevice(req.params.id);
      if (!device) return res.status(404).json({ message: "Device not found" });
      const client = createHikClient({ ...device, port: device.port ?? 80 });
      const snap = await client.getSnapshot();
      if (!snap.ok || snap.buffer.length === 0) {
        return res.status(502).json({ message: snap.message || "Snapshot failed" });
      }
      res.set("Content-Type", snap.contentType);
      res.set("Cache-Control", "no-store");
      res.send(snap.buffer);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/hik/devices/:id/events", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const device = await storage.getHikDevice(req.params.id);
      if (!device) return res.status(404).json({ message: "Device not found" });
      const client = createHikClient({ ...device, port: device.port ?? 80 });
      const hoursBack = req.query.hoursBack ? parseInt(req.query.hoursBack as string) : 168;
      const events = await client.getRecentEvents(200, hoursBack);
      res.json(events);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/hik/devices/:id/unlock", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const device = await storage.getHikDevice(req.params.id);
      if (!device) return res.status(404).json({ message: "Device not found" });
      const client = createHikClient({ ...device, port: device.port ?? 80 });
      const doorNo = device.doorNo ?? 1;
      const result = await client.remoteUnlock(doorNo);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // Get today's attendance across all devices for a club
  app.get("/api/hik/attendance", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const clubId = req.query.clubId as string;
      if (!clubId) return res.status(400).json({ message: "clubId required" });
      const devices = await storage.getHikDevices(clubId);
      const members = await storage.getMembers(clubId);
      const memberMap = new Map(members.map(m => [String(m.memberNumber), m]));

      const allEvents: any[] = [];
      for (const device of devices) {
        try {
          const client = createHikClient({ ...device, port: device.port ?? 80 });
          const events = await client.getRecentEvents(500, 24);
          for (const evt of events) {
            allEvents.push({
              ...evt,
              deviceId: device.id,
              deviceName: device.name,
              deviceRole: device.role || "entrance",
              member: memberMap.get(evt.employeeNo) || null,
            });
          }
        } catch { /* device unreachable */ }
      }

      // Sort by time desc
      allEvents.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

      // Compute occupancy: track each member's last event per role
      const today = new Date().toISOString().split("T")[0];
      const todayEvents = allEvents.filter(e => e.time.startsWith(today));

      const entryEvents = todayEvents.filter(e => (e.deviceRole === "entrance" || e.deviceRole === "both") && e.status === "granted");
      const exitEvents = todayEvents.filter(e => (e.deviceRole === "exit" || e.deviceRole === "both") && e.status === "granted");
      const deniedEvents = todayEvents.filter(e => e.status === "denied");

      // Occupancy: members who entered but haven't exited yet (by employeeNo, last event type)
      const memberLastEvent = new Map<string, { type: "entry" | "exit"; time: string }>();
      for (const evt of todayEvents) {
        if (evt.status !== "granted") continue;
        const role = evt.deviceRole;
        const isEntry = role === "entrance" || (role === "both" && (evt.direction === "in" || evt.direction === "entry"));
        const isExit = role === "exit" || (role === "both" && (evt.direction === "out" || evt.direction === "exit" || evt.direction === "check-out"));
        const type: "entry" | "exit" = isEntry && !isExit ? "entry" : "exit";
        const prev = memberLastEvent.get(evt.employeeNo);
        if (!prev || new Date(evt.time) > new Date(prev.time)) {
          memberLastEvent.set(evt.employeeNo, { type, time: evt.time });
        }
      }

      const insideEmployeeNos = [...memberLastEvent.entries()]
        .filter(([, v]) => v.type === "entry")
        .map(([k]) => k);

      const insideMembers = insideEmployeeNos.map(no => memberMap.get(no)).filter(Boolean);

      res.json({
        allEvents: allEvents.slice(0, 100),
        todayEntries: entryEvents.length,
        todayExits: exitEvents.length,
        todayDenied: deniedEvents.length,
        insideCount: insideMembers.length,
        insideMembers,
        recentDenied: deniedEvents.slice(0, 10),
      });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  return httpServer;
}
