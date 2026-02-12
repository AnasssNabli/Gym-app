# GyManager - Multi-Club Gym Management System

## Overview
A modern multi-club gym management web application with glassmorphism UI. Built with Express.js backend, React frontend, and PostgreSQL database.

## Architecture
- **Frontend**: React + TypeScript + Tailwind CSS with glassmorphism theme + Vite
- **Backend**: Express.js with JWT authentication
- **Database**: PostgreSQL via Drizzle ORM
- **Styling**: Tailwind CSS with glassmorphism effects, dark/light mode

## Key Files
- `shared/schema.ts` - All database schemas and types
- `server/routes.ts` - All API routes with auth middleware
- `server/storage.ts` - Database storage layer (IStorage interface + DatabaseStorage)
- `server/db.ts` - Database connection
- `server/seed.ts` - Seed data
- `client/src/App.tsx` - Root component with routing and auth
- `client/src/lib/auth.tsx` - Auth context, JWT token management
- `client/src/components/app-sidebar.tsx` - Sidebar with club selector
- `client/src/pages/` - All page components

## Auth
- JWT-based authentication with bcrypt password hashing
- Default admin: username `admin`, password `admin123`
- Token stored in localStorage, sent via Authorization header

## Database Tables
- users, clubs, members, subscriptions, payments, expenses, access_logs
- All tables (except users) have club_id for multi-club isolation

## API Routes (all prefixed /api)
- POST /api/auth/login
- GET/POST/PATCH/DELETE /api/clubs
- GET/POST/PATCH/DELETE /api/members
- GET/POST /api/subscriptions
- GET/POST /api/payments
- GET/POST/PATCH/DELETE /api/expenses
- POST /api/access/check
- GET /api/dashboard
- GET /api/members/qr/:code

## Running
- `npm run dev` starts the app on port 5000
- `npm run db:push` pushes schema to database

## Currency
- MAD (Moroccan Dirham) used throughout
