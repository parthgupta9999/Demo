# Upload these files to the AI (no zip needed)

## Recommended order
1. `00_START_HERE.md` (this file)
2. `PROJECT_DATA_FLOW.md` — **main architecture + data flow** (also available as `.txt`)
3. `publicReadme.md` — product UX / how users use Harvest
4. `Object-detection-readme.md` — few-shot OD pipeline
5. `API_ROUTES.md` — every Flask endpoint
6. `TESTING_GUIDE.md` — how the system is tested
7. `DEV_SETUP.md` — local/dev setup quirks
8. `CONTENTS.md` — what was in the full code pack

## What to tell the model
Paste or attach the files above, then say:

> You are helping me prepare for a software engineering interview about the Harvest digital-agriculture platform (ICICLE / Tapis). Read PROJECT_DATA_FLOW.md first, then the other docs. Be ready to explain: architecture, tech stack, auth (Tapis JWT), pipeline lifecycle, how Flask + Postgres + Tapis Jobs/HPC interact, object detection → classifier → shapefile flow, and important code nuances. Quiz me and also answer deep dive questions.

## If you still need source code
- Prefer a **GitHub repo link** (best for full nuance)
- Or upload individual files from the `Harvet/` folder (`.py`, `.tsx`, `.md`) — not the zip
- Priority source files if the model allows only a few:
  1. `server/flask_server.py`
  2. `server/db.py`
  3. `server/steps.py`
  4. `client/app/utils/utils.tsx`
  5. `client/app/routes/dashboard.tsx`
