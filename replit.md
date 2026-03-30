# GyManager - Multi-Club Gym Management System

## Overview
A modern multi-club gym management web application with glassmorphism UI. Built with Express.js backend, React frontend, and PostgreSQL database. Features role-based access control with dynamic permissions for staff agents.

## Architecture
- **Frontend**: React + TypeScript + Tailwind CSS with glassmorphism theme + Vite
- **Backend**: Express.js with JWT authentication + role-based permissions
- **Database**: PostgreSQL via Drizzle ORM
- **Styling**: Tailwind CSS with glassmorphism effects, dark/light mode

## Key Files
- `shared/schema.ts` - All database schemas, types, and AVAILABLE_PERMISSIONS constant
- `server/routes.ts` - All API routes with auth + permission middleware
- `server/storage.ts` - Database storage layer (IStorage interface + DatabaseStorage)
- `server/db.ts` - Database connection
- `server/seed.ts` - Seed data
- `client/src/App.tsx` - Root component with routing, auth, top bar (quick actions + global search)
- `client/src/lib/auth.tsx` - Auth context, JWT token management, hasPermission helper
- `client/src/components/app-sidebar.tsx` - Sidebar with club selector + permission-gated navigation
- `client/src/pages/` - All page components

## Auth & Permissions
- JWT-based authentication with bcrypt password hashing
- Default admin: username `admin`, password `admin123`
- Token stored in localStorage, sent via Authorization header
- User roles: `admin` (all access), `agent` (permission-based access)
- Available permissions: dashboard, clubs, members, subscriptions, payments, expenses, agents, closures
- Permissions enforced both client-side (sidebar gating) and server-side (middleware)

## Database Tables
- users (with role, permissions array, displayName, clubId)
- clubs, members (with gender, notes, balance, photo), subscriptions (with isRenewal, isTrialSession), payments, expenses, access_logs
- packs (subscription packages per club: name, durationDays, price)
- daily_closures (date, totalIncome, totalExpenses, totalTrialSessions, netAmount, transferMethod, transferReference, notes, closedBy, status)
- All tables (except users) have club_id for multi-club isolation

## API Routes (all prefixed /api)
- POST /api/auth/login
- GET/POST/PATCH/DELETE /api/agents (admin only)
- GET/POST/PATCH/DELETE /api/clubs
- GET/POST/PATCH/DELETE /api/members (permission: members)
- GET /api/members/:id/profile (permission: members)
- GET/POST /api/subscriptions (permission: subscriptions) - supports isRenewal and isTrialSession flags
- GET/POST/PATCH/DELETE /api/packs (permission: subscriptions)
- GET/POST /api/payments (permission: payments)
- GET/POST/PATCH/DELETE /api/expenses (permission: expenses)
- GET /api/closures (permission: closures) - list daily closures
- GET /api/closures/data (permission: closures) - get closure calculation data for a date
- POST /api/closures (permission: closures) - close a day
- POST /api/access/check
- GET /api/dashboard (permission: dashboard) - includes todayBreakdown and closureStatus
- GET /api/members/qr/:code
- POST /api/upload (photo upload)

## Pages
- Login - Glassmorphism login form
- Dashboard - Enhanced stats: revenue breakdown, cash/card/transfer, credits, expenses, today's payments table, operations donut chart, expiring subscriptions, revenue trend, subscription types, today breakdown (new/renewals/trials)
- Clubs - CRUD management
- Members - Grid/card view with search, status/gender filters, A-Z alphabetical filter, table view toggle
- Member Profile (/members/:id) - Detailed card with personal/club info, notes, active subscriptions, tabs for history
- Packs - CRUD management of subscription packages (name, duration, price per club)
- Subscriptions - Management with member linking, pack-driven auto-fill, renewal toggle, trial session quick action (30 MAD)
- Payments - Record payments against subscriptions (scrollable, 20 recent by default, date-filtered total)
- Credits - Members with outstanding balances, WhatsApp messaging, total credit amount
- Expenses - Track operational costs by category (rent, salary, electricity, equipment, maintenance, cleaning, transport, plumbing, technician, supplies, other)
- Closures (Cloturé) - Daily end-of-day accounting: auto-calculates income, expenses, net amount for bank transfer, payment method breakdown, closure history
- Agents - Staff user management with dynamic permission checkboxes

## Running
- `npm run dev` starts the app on port 5000
- `npm run db:push` pushes schema to database

## Currency
- MAD (Moroccan Dirham) used throughout

## Hikvision Biometric Access Control
- Full integration with Hikvision DS-K1T343MFWX (face + fingerprint terminal)
- `server/hikvision.ts` - ISAPI HTTP Digest auth client: addUser, deleteUser, uploadFace, userExists, getRecentEvents, remoteUnlock
- `shared/schema.ts` - `hikDevices` table (id, clubId, name, ip, port, username, password, isActive, role, doorNo)
- `client/src/pages/hik-devices.tsx` - Device CRUD with role/doorNo, test connection, full sync, "Ouvrir" unlock button, events viewer, Sync All button
- `client/src/pages/access-control.tsx` - Live access monitoring: door unlock buttons, occupancy widget, real-time event feed (15s auto-refresh), denied access alerts, today's stats
- API routes under `/api/hik/`: GET/POST/PATCH/DELETE devices, test, sync, enroll member, revoke, events, unlock, attendance
- Device roles: entrance/exit/both — controls occupancy calculation logic
- Sync logic: active-subscription members get added with face photo, expired members get revoked
- Multi-device enrollment: face captured once, enrolled on all selected terminals simultaneously
- Sync All: one button syncs all club devices at once
- Remote door unlock: `PUT /ISAPI/AccessControl/RemoteControl/door/:doorNo` via ISAPI
- Attendance API: `/api/hik/attendance?clubId=` - fetches 24h events from all devices, computes occupancy
- Member profile: "Enrôler (Face)" + "Révoquer" buttons with multi-device checkbox selection
- Sidebar links: "Accès Biométrique" at `/hik` + "Accès Live" at `/access` (admin only)

## Internationalization (i18n)
- **File**: `client/src/lib/i18n.tsx` - I18nProvider context, useI18n hook, all translations
- **Languages**: French (fr, default), Arabic (ar, with RTL), English (en)
- **Storage**: localStorage key `gym_language`, defaults to French
- **RTL**: Arabic mode sets `dir="rtl"` and `lang="ar"` on `<html>` element
- **Usage**: `const { t, language, setLanguage, dir } = useI18n();` then `t("key.subkey")`
- **Switcher**: Globe icon in top header bar, dropdown with 3 language options
- **Coverage**: All pages, sidebar, login, dashboard, members, subscriptions, payments, expenses, packs, closures, agents

## WhatsApp Messaging
- `client/src/lib/whatsapp.ts` - Shared helpers: `buildWelcomeMessage`, `buildBirthdayMessage`, `buildWhatsAppUrl`
- Welcome message sent after subscription creation (both member-profile and subscriptions pages)
- Birthday message template: personalized greeting in French with gym emojis

## Birthday Feature
- **Page**: `/members/birthdays` — shows members with birthdays today / this week / this month
- **Sidebar**: "Anniversaires" link with cake icon under members section
- **API**: `GET /api/members/birthdays?clubId=&filter=today|week|month`
- Members sorted by days until birthday (today's first, highlighted in yellow)
- Age badge shows current age and days remaining for upcoming birthdays
- Green WhatsApp button per member; "Envoyer à tous" bulk button for today's group
- Birthday message auto-filled: personalized with first name
- Storage: `getBirthdayMembers(clubId, filter)` — JS-side filtering on month/day

## Subscription Renewal Dates
- When creating a new subscription, start date auto-fills from last subscription's end date
- Auto-detects renewal (sets `isRenewal=true`) when member has prior subscriptions
- Blue banner shown in form when renewal is detected (can be toggled off)
- Same behavior on both Member Profile and Subscriptions pages

## Recent Changes
- Full i18n integration: French, Arabic (RTL), English with language switcher in header
- Added biometric access enrollment buttons (Fingerprint + Face) to member form and profile page (placeholder for device API)
- Restricted subscription pause/edit/delete to admin-only (agents cannot modify subscriptions)
- Added dedicated Closure History page with full details and "Show All" button
- Added date range support for closures (From/To date pickers)
- Added daily closure (Cloturé) system: dailyClosures table, /api/closures endpoints, Closures page with auto-calculation
- Added trial session support: isTrialSession flag on subscriptions, "Trial Session" quick button on subscriptions page (30 MAD, 1 day)
- Added renewal tracking: isRenewal flag on subscriptions, renewal toggle in subscription form
- Expanded expense categories: cleaning, transport, plumbing, technician, supplies added
- Added "closures" permission to AVAILABLE_PERMISSIONS
- Dashboard now includes todayBreakdown (new subscriptions, renewals, trial sessions, net amount) and closureStatus
