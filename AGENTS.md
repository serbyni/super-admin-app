<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Design skill (ui-ux-pro-max)

`.claude/skills/ui-ux-pro-max` (v2.15.0, MIT) gives UX/layout guidance and a searchable style
database. Use it for structure, hierarchy, accessibility and the pre-delivery checklist only:

- Colours, fonts, radii, shadows and spacing come from the `@theme` tokens in
  `src/app/globals.css`. Map any palette or font it suggests to an existing token, or add a new
  token there. Never paste its hex values or sizes into components.
- No Tailwind arbitrary values (`bg-[#…]`, `w-[…]`); no `tailwind.config.js` (Tailwind v4).
- Texts go through next-intl (EN/FR/AR, RTL for Arabic); nothing hard-coded.
