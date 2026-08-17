# Harvet pack — contents index

Curated subset of Harvest for interview prep / AI codebase understanding.

## Start here

- **`PROJECT_DATA_FLOW.md`** — architecture, tech stack, full request/data flow, interview nuances
- `publicReadme.md` — product tutorial
- `Object-detection-readme.md` — few-shot OD pipeline
- `README.md` — local/dev setup
- `TESTING_GUIDE.md` — test architecture

## Config & deploy

- `harvest.yml` — conda Python deps
- `Dockerfile`, `dev.Dockerfile`, `entrypoint.sh`, `build.sh`
- `downloadStream.js`, `tapis.patch`
- `client/package.json`, Vite/Remix/tsconfig, `client/.env`
- `server/config.yaml`

## Backend (Flask)

- `server/flask_server.py` — all HTTP endpoints
- `server/db.py` — Postgres schema/CRUD
- `server/steps.py` — Tapis job builders
- Supporting: `TapisUtil.py`, `acl.py`, `pipelines.py`, `Pipeline*.py`, workers, `job_scripts/`
- `server/tests/`

## Frontend (Remix)

- `client/app/root.tsx`, entry files
- `client/app/utils/` — API base URL, JWT helpers
- `client/app/context/PipelineContext.tsx`
- `client/app/routes/` — all pipeline / OD / workflow routes
- `client/app/components/` — NewPipeline, Dashboard, FileExplorer, ImageAnnotation, ModelSelector, WorkflowBuilder, …

## HPC workloads

- `Parth_contribution/` — Apptainer `.def` + Python for classifier / shapefile jobs

## Intentionally omitted

`node_modules`, builds, logs, `.git`, `.sif` binaries, demo images, Storybook stories, secrets.
