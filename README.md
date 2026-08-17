# Harvest — Interview / AI Context Pack

Curated subset of the **Harvest** digital-agriculture platform (ICICLE / Tapis) for interview prep and AI code understanding.

> This is **not** the full production repo. It contains the important architecture docs, Flask core, Remix routes/components, and HPC Apptainer scripts needed to understand how the system works.

## Start here (for AI models)

1. Read **`PROJECT_DATA_FLOW.md`** first — architecture, tech stack, full request/data flow, nuances.
2. Then **`publicReadme.md`** — product UX / user flows.
3. Then **`Object-detection-readme.md`** — few-shot OD pipeline.
4. Then **`API_ROUTES.md`** — Flask endpoint map.
5. Then source: `server/flask_server.py`, `server/db.py`, `server/steps.py`, `client/app/utils/utils.tsx`.

Combined attachable brief: `interview_brief/Harvest_Interview_Brief.txt` (and PDF).

## Prompt for Perplexity / other models

```
Read PROJECT_DATA_FLOW.md first, then this repo. Help me prepare for a software engineering interview about Harvest (Remix + Flask + Postgres + Tapis Jobs on HPC). Summarize architecture, then quiz me junior→senior on auth, pipeline lifecycle, OD→classifier→shapefile, and control-plane (Postgres) vs data-plane (Tapis FS).
```

## Layout

| Path | Purpose |
|------|---------|
| `PROJECT_DATA_FLOW.md` | Main architecture + data flow |
| `client/` | Remix UI — routes, key components, API utils |
| `server/` | Flask API, Postgres (`db.py`), Tapis job builders (`steps.py`) |
| `Parth_contribution/` | Apptainer workloads that run on GPU HPC |
| `interview_brief/` | Single-file brief for upload if needed |
| `Dockerfile`, `harvest.yml`, `entrypoint.sh` | Deploy / env |

## Tech (short)

Remix/React + Flask + PostgreSQL + Tapis (auth/files/jobs/vault) + Apptainer on HPC (Pitzer/Expanse/…).
