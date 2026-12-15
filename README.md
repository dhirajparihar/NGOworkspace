# NGO Workspace

Operational task, compliance, and handover management platform for NGO consultancies, built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, and **MongoDB (Mongoose + Zod)**.

## Prerequisites
   
- **Node.js** 20+ (tested on Node v22.12.0)
- **MongoDB** Replica Set (MongoDB Atlas M0/M10+, or local `mongod --replSet rs0`) h

## Getting Started

1. **Configure environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   Update `MONGODB_URI`, `SESSION_SECRET`, and `SEED_ADMIN_*` in `.env.local`.

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Seed initial workspace data** (Admin account, 13 NGO compliance services, default `WorkspaceSettings`, and task sequence counter):
   ```bash
   npm run seed
   ```

4. **Run the development server**:
   ```bash
   npm run dev
   ```
   Visit [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — Start Next.js dev server
- `npm run build` — Build production bundle
- `npm run start` — Start production server
- `npm run typecheck` — Run TypeScript type checker
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit & MongoDB Replica Set integration tests
- `npm run seed` — Seed initial Admin user, 13 NGO services, and workspace defaults

## Prototype Reference

The original 20 HTML prototype screens and design specification live in `stitch_remix_of_ngo_task_manager/`.
