# Goonj News Studio

Single-channel newsroom editor and reporter portal for **Goonj** (YouTube, Instagram, Facebook).

## Stack

- **Framework**: Next.js 16 (App Router, TypeScript strict)
- **Styling**: Tailwind CSS v4 + Goonj Blue/Orange design tokens (light & dark, Hindi + English)
- **Database**: Neon PostgreSQL + Drizzle ORM
- **Auth**: Auth.js (NextAuth v5) — Mobile + Password credentials, role-based access (`admin` / `reporter`), instant session revocation via `sessionVersion`
- **Cache & Rate Limiting**: Upstash Redis
- **Media**: Cloudinary (direct signed uploads, chunked large uploads, H.264/AAC derivatives, private reporter ID docs)
- **Rendering**: Remotion + `@remotion/player` + `@remotion/vercel` (Vercel Sandbox) + Vercel Blob (temp output, copied to Cloudinary and deleted)
- **AI**: Google Gemini (`gemini-3.8-flash`), Groq (`openai/gpt-oss-120b`, `whisper-large-v3`), fal.ai precision models (`topaz/sharpen/image`, `topaz/upscale/image/precision`, `topaz/upscale/video/precision`, `fal-ai/deepfilternet3`)

## Local Setup

1. Copy `.env.example` to `.env.local` and fill in all values.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Push schema to Neon & seed initial Admin + default Goonj branding:
   ```bash
   npm run db:push
   npm run db:seed
   ```
4. Link Vercel for local Sandbox testing (`VERCEL_OIDC_TOKEN` refreshes every 12h):
   ```bash
   vercel link
   vercel env pull .env.local
   ```
5. Start the dev server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start local Next.js dev server
- `npm run build` — Production build
- `npm run lint` — ESLint check
- `npm run typecheck` — TypeScript `--noEmit` check
- `npm run test` — Run Vitest test suite
- `npm run db:generate` — Generate Drizzle SQL migrations
- `npm run db:migrate` — Apply Drizzle migrations
- `npm run db:push` — Push schema directly to Neon
- `npm run db:seed` — Seed initial Admin & default Goonj brand settings

## Production Deploy Checklist (Vercel)

1. **Neon PostgreSQL**: Run `npm run db:migrate` (or `db:push`) and `npm run db:seed` against production `DATABASE_URL`.
2. **Environment Variables**: Configure all keys from `.env.example` in Vercel Project Settings (`AUTH_SECRET`, `AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `CLOUDINARY_*`, `UPSTASH_REDIS_*`, `BLOB_READ_WRITE_TOKEN`, `CRON_SECRET`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `FAL_KEY`).
3. **Vercel Sandbox**: `VERCEL_OIDC_TOKEN` is injected automatically in Vercel production.
4. **Vercel Cron (Hobby Plan Compatible)**: `vercel.json` schedules `/api/render/reconcile` once daily (`0 2 * * *`) to meet Vercel Hobby plan limits, and `GET /api/render` also automatically reconciles any stuck render jobs older than 15 minutes on demand.
5. **First Login**: Sign in with `ADMIN_MOBILE` / `ADMIN_PASSWORD` and complete the forced password change.
6. **PWA Testing**:
   - **Android Chrome**: Install PWA → Share from WhatsApp directly to **Goonj** (`/admin/quick-add?shared=1`).
   - **iPhone Safari**: Add to Home Screen → use gallery upload in Quick Add / Reporter Portal.
   - **Desktop**: Install PWA from address bar and test 3-panel Editor (`/editor/[projectId]`).

## Canvas Flyer & Thumbnail Editor (Konva + Polotno Preview)

- **Production Engine**: `Konva` + `react-konva` (`src/lib/design-engine/konva/KonvaCanvasEditor.tsx`) loaded via `next/dynamic(..., { ssr: false })` at `/editor/[projectId]/design`.
- **Features**: `F1`–`F12` flyer presets (`1:1`, `4:5`, `9:16`) + `YT1`–`YT4` YouTube thumbnail presets (`16:9`), Devanagari fonts, QR code generator, Brand Kit & Cloudinary Gallery integration, safe-area & snap guides, AI text rewrite, Safety Check gated cloud export (`POST /api/designs/[designId]/export`), and full-resolution PNG/JPG download.
- **Polotno Evaluation (Preview Only)**:
  - Keep `NEXT_PUBLIC_ENABLE_POLOTNO_TRIAL=false` and `NEXT_PUBLIC_POLOTNO_KEY=` empty in **Production**.
  - To evaluate Polotno in a separate Vercel Preview environment, set `NEXT_PUBLIC_ENABLE_POLOTNO_TRIAL=true` and `NEXT_PUBLIC_POLOTNO_KEY=<key>` scoped strictly to **Preview** in Vercel Project Settings.
  - Run `npm run check:polotno` in CI to ensure Polotno is never enabled or bundled in production.

## Video Timeline Editor (Remotion + Konva Overlay)

- **Route**: `/editor/[projectId]/timeline` (accessible from the **Timeline Editor** button in `/editor/[projectId]`).
- **Single Render Engine**: Preview uses `@remotion/player` with `EditorComposition` (`useProxyMedia: true` at `NEXT_PUBLIC_VIDEO_PROXY_WIDTH=720`), and final 1080p MP4 export uses the same `EditorComposition` via the existing Vercel Sandbox `renderMediaOnVercel` queue (`/api/video-projects/[id]/export`).
- **Env Vars**: `NEXT_PUBLIC_VIDEO_TIMELINE_ENABLED=true`, `NEXT_PUBLIC_VIDEO_PROXY_WIDTH=720`.
- **Remotion Licence Note**: Remotion is free for individuals and companies up to 3 people. If the team grows beyond 3 people, review and upgrade your Remotion licence accordingly. See `THIRD_PARTY.md` for all component licences.
