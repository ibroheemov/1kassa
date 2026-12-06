---
name: handoff-update
description: Update docs/HANDOFF.md at the end of a session or when the context is half used, so a fresh session can continue. Use when the person says "wrap up", "handoff", "new session", or before stopping.
---

# Handoff update

Rewrite (don't just append to) `docs/HANDOFF.md` so it stays short and current:

1. **State**: what exists (components, templates, episodes and their status: draft / approved+tag / exported).
2. **Current video**: id, where it is in the workflow (script approved? voice? plan? preview? approved?),
   open questions for the person, the last feedback not yet done.
3. **Decisions and preferences** learned this session (e.g. "never music with lyrics", voice id, pronunciation
   pairs added, language choice). Move lasting rules into CLAUDE.md instead.
4. **How to run**: the 3-5 commands that matter right now.
5. **Next steps**: a short numbered list.
6. **Gotchas** hit this session (and fixes).

Then `npm run lint`, commit docs + code (never `out/`, never `.env`), and tell the person a new session can start
by reading CLAUDE.md and docs/HANDOFF.md.
