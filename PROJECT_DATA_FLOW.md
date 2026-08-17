# Harvest — Project Data Flow, Architecture & Working Guide

This document explains how **Harvest** works end-to-end: product purpose, tech stack, request/data flow, and where each nuance lives in the code. Use it together with the curated source in this `Harvet/` folder.

---

## 1. What Harvest is

**Harvest** is an ICICLE digital-agriculture web platform. Stakeholders:

1. Upload / browse farm imagery on **HPC storage** (via Tapis Files)
2. Build **pipelines** (or reusable **workflows**) that:
   - Preprocess drone imagery (geo-tie crops with shapefile + drone CSV)
   - Train classifiers on GPU HPC
   - Run inference
   - Run **object detection** (OWLv2, Grounding DINO, YOLOE, SAM3, … from Patra catalog)
   - Run **classification** on detection crops (e.g. DINOv3)
   - Generate **shapefile / heatmap** outputs for spraying / residue maps
3. Poll job status and download results

Harvest is primarily an **orchestrator**. Heavy ML runs as **Tapis Jobs** (Apptainer/SIF on systems like Pitzer, Expanse, Ascend, Cardinal). Postgres holds pipeline/workflow state; files and models live on Tapis systems.

**Entry for users:** Tapis UI plugin at `https://icicleai.tapis.io` → Harvest sidebar.

---

## 2. Tech stack

| Layer | Technology |
|--------|------------|
| Frontend | Remix 2 + Vite 5, React 18, TypeScript, Mantine 7, MUI, axios, react-query, react-cookie |
| Tapis UI libs | `@tapis/tapisui-api`, `tapisui-common`, `tapisui-hooks` (file browser, auth) |
| Backend API | Flask 2.3 + flask-cors — **entry: `server/flask_server.py`** (port **11111**) |
| Auth | Tapis OAuth / JWT (`Tapis-Token` header; cookies `tapis-token` / `X-Tapis-Token`) |
| Database | PostgreSQL via `psycopg2` pool (`server/db.py`) |
| Job submission | Tapis Jobs API `POST /v3/jobs/submit` (`server/steps.py`) |
| Files | Tapis Files API (`/v3/files/ops`, `/v3/files/content`) |
| Secrets | Tapis Security Vault (Hugging Face tokens) |
| Model catalog | Patra (`patraserver` / `patrabackend` on Tapis pods) |
| Geo / CV | OpenCV, geopandas, fiona, Pillow, numpy, pandas |
| Annotation assist | SAM3 service `sam3-sailab.nrp-nautilus.io` |
| Containers | Docker (Rocky + conda + npm); Apptainer `.def` under `Parth_contribution/` |
| Python env | Conda from `harvest.yml` (env names like `digag` / `harvestdb`) |
| Process start | `entrypoint.sh` → Remix client `:3000` + Flask `:11111` |

**Not the main entry:** `server/app.py` is an older/simpler Flask stub. Production logic is in `flask_server.py`.

---

## 3. High-level architecture

```
┌──────────────────────┐   JWT (cookie → Tapis-Token header)   ┌──────────────────────┐
│  Remix Client        │ ────────────────────────────────────► │  Flask API           │
│  client/ (port 3000) │ ◄──────── JSON / images / status ──── │  flask_server.py     │
│                      │                                       │  port 11111          │
└──────────┬───────────┘                                       └──────────┬───────────┘
           │ TapisProvider (browse files in browser)                      │
           ▼                                                              ▼
┌──────────────────────┐                                       ┌──────────────────────┐
│  icicleai.tapis.io   │ ◄── jobs.submit / files / vault ──────│  steps.py            │
│  OAuth + Files + Jobs│                                       │  TapisUtil.py        │
└──────────────────────┘                                       └──────────┬───────────┘
                                                                          │
           ┌──────────────────────┐                                       ▼
           │  PostgreSQL          │◄── pipeline / workflow / OD state ── db.py
           │  (pipeline configs,  │                            ┌──────────────────────┐
           │   job ids, steps)    │                            │  HPC (SLURM GPU)     │
           └──────────────────────┘                            │  Apptainer SIF apps  │
                                                               │  → results on FS     │
                                                               └──────────────────────┘
```

---

## 4. End-to-end request lifecycle

### 4.1 Login / session

1. User opens Harvest from Tapis UI (or hits Flask `/tapisui-entry?jwt=...`).
2. Flask sets cookies and redirects to the frontend (`FRONT_URL`).
3. Client reads JWT from `tapis-token` cookie (`access_token`) via helpers in `client/app/utils/utils.tsx` (`getC`, `fetchAndReturnData`, `SubmitData`).
4. Every Flask call sends header: `Tapis-Token: <jwt>`.

**Nuance:** Browser also talks to Tapis **directly** (file explorer) through `@tapis/tapisui-*`. Flask is used when server-side vault, job submit, DB, or file proxy is needed.

### 4.2 Dashboard → create pipeline

1. `dashboard.tsx` loads pipelines (`GET /pipelines`) and workflows (`GET /workflows`, `/workflows/shared`).
2. `NewPipeline` posts step flags to `POST /newpipe/<id>` → `db.create_pipeline()` stores which steps are enabled (preprocess, train, infer, object_detector, classifier, shapefile, …).
3. User is routed into Remix file-based routes under `pipeline.$pipeid.*`.

### 4.3 Configure a step (classic ML example: training)

1. Route e.g. `pipeline.$pipeid.training.model-sel.tsx` collects form fields (system, data path, LR, batch, epochs, GPUs, algorithm, base model).
2. Client posts to Flask (`/settrain/<ids>`, labeling via `/label/<ids>`, etc.).
3. `db.py` persists training config / labels.
4. A step runner in `steps.py` builds a Tapis job JSON (appId, execSystem, queue, container image via postit URL, env including HF token from vault) and submits.
5. Overview / progress UI polls `/get_job_status/<job_id>`, `/updatejobs/<id>/<step>`, or pipeline-specific status endpoints.
6. On success, model is downloadable and appears for later inference.

### 4.4 Inference / preprocess / visualization

| Step | Typical Flask surface | Notes |
|------|----------------------|--------|
| Preprocess | `/setpre/<ids>` | Needs image dir + shapefile dir + drone CSV |
| Image crop | `/img-crop/<ids>` | Standalone data prep |
| Extract frames | `/extract-frames/<ids>` | ARA video stream frames |
| Inference | `/api/pipeline/<pipeId>/inf/submit` | Uses user-trained models |
| Visualization | `/setvis`, gallery/heatmap APIs | Needs preprocess + inference in same pipeline |
| Heatmap / shapefile | `/api/pipeline/.../heatmap/*`, `/shapefile/generate` | Geospatial spray/residue maps |

### 4.5 Object detector → classifier → shapefile (modern path)

1. Configure OD: `POST /api/pipeline/<pipeId>/object_detector/configure` (model from Patra, classes/terms, paths).
2. Submit: `POST .../object_detector/submit` → `steps.ObjectDetector` → Tapis job.
3. Poll: `.../object_detector/status`; download JSON: `.../object_detector/download`.
4. Classifier setup/crop/configure → submit classifier job (uses OD boxes + reference patches).
5. Shapefile generate from detection/classification JSON → grid polygons / maps.

### 4.6 Few-shot object-detection flow (separate Remix routes)

Documented in `Object-detection-readme.md`. Routes under `object-detection.*`:

1. Annotate images (canvas + optional SAM3 assist)
2. Build class supports
3. Configure & run detection
4. Configure & run classification

Flask helpers include `/generate_class_supports/<ids>`, `/object-detection/...`, `/object-classification/...`, query-image configuration updates.

### 4.7 Workflows

Workflows are reusable step templates stored in Postgres:

- CRUD: `/workflows`, `/workflows/<wid>`
- Share / publish review: publish-request endpoints
- Execute: `POST /workflows/<wid>/execute` materializes a pipeline from the template

UI: `workflow-builder.tsx` + `components/WorkflowBuilder/`.

---

## 5. Where state lives

| Concern | Store | Code |
|---------|--------|------|
| Pipeline step flags, train/infer/OD/classifier configs, job IDs | **PostgreSQL** | `server/db.py` |
| In-memory pipeline objects (legacy / secondary) | Process memory | `Pipeline.py`, `PipelineManager.py` |
| Images, models, result JSON, shapefiles | **Tapis system FS** (scratch/project) | Tapis Files + Flask proxies (`/get_file`, `/get_img`, …) |
| HF gated-model tokens | **Tapis Vault** | vault routes in `flask_server.py`; `hfTokenManager.ts` |
| Auth session | Cookies + JWT | `root.tsx`, `utils.tsx`, `/tapisui-entry` |

**Interview nuance:** Harvest does not “own” the datasets long-term in app storage; the DB is a **control plane**, Tapis FS is the **data plane**.

---

## 6. Client ↔ server conventions (critical nuances)

File: `client/app/utils/utils.tsx`

- **API base URL** is hardcoded: `https://127.0.0.1:11111`
  - Docker/prod builds often `sed`-replace this with the pod host (e.g. `harvest.pods.icicleai.tapis.io`)
- Auth header name: **`Tapis-Token`** (not `Authorization: Bearer` in most places)
- Cookie shapes:
  - `tapis-token` → JSON with `access_token`
  - also checks `X-Tapis-Token` / `token`
- Remix loaders often extract JWT server-side with `getC(cookieHeader)` then call Flask
- SAM3 annotation URL: `https://sam3-sailab.nrp-nautilus.io`

File: `client/app/root.tsx`

- Mantine theme + TapisProvider + cookie provider wrap the app

---

## 7. Backend module map

| File | Role |
|------|------|
| `flask_server.py` | **All** HTTP routes: auth, pipelines, workflows, OD/classifier, Patra, vault, files, jobs, heatmaps |
| `db.py` | Connection pool, schema helpers, CRUD for pipelines/workflows/OD state |
| `steps.py` | Job runner classes: Preprocess, Semisupervised, Inference, ObjectDetector, Classifier, Heatmap, … — builds Tapis payloads |
| `TapisUtil.py` | Thin helpers around Tapis client usage |
| `acl.py` | Access control helpers |
| `pipelines.py` | Pipeline-related helpers used by Flask |
| `job_scripts/` | SLURM / script writer / scheduler pieces for HPC |
| `Parth_contribution/*.py` + `*.def` | What actually runs **inside** Apptainer on GPU nodes (classifier, shapefile) |
| `InfWorker.py` / `TrainWorker.py` / `PreWorker.py` | Older worker-style paths for classic infer/train/pre |
| `app.py` | Legacy stub — do not confuse with production entry |

---

## 8. Frontend route map (Remix file-based)

| Route pattern | Purpose |
|---------------|---------|
| `dashboard.tsx` | Home: create pipeline, list pipelines/workflows |
| `pipeline.$pipeid.tsx` | Pipeline shell / layout |
| `pipeline.$pipeid.overview.tsx` | Status / downloads |
| `pipeline.$pipeid.training.*` | Model select → label → progress |
| `pipeline.$pipeid.inference.*` | Model select → progress |
| `pipeline.$pipeid.preprocessing.*` | Data collect / crop / progress |
| `pipeline.$pipeid.object_detector.*` | Configure → progress → download |
| `pipeline.$pipeid.classifier.*` | Setup → crop → configure → progress |
| `pipeline.$pipeid.shapefile.*` | Generate → progress → visualize |
| `pipeline.$pipeid.visualization.*` | Gallery / heatmap |
| `pipeline.$pipeid.data-mov.extract-frames.tsx` | Frame extraction |
| `object-detection*.tsx` | Few-shot OD multi-step flow |
| `workflow-builder.tsx` | Visual workflow authoring |

Key components: `NewPipeline`, `ModelSelector` / `PatraModelCards`, `FileExplorer`, `ImageAnnotation`, `WorkflowBuilder`, `PipelineContext`.

---

## 9. Product capability → code path cheat sheet

### Training

Dashboard → Training (+ optional Preprocess) → model params → optional labeler → Tapis train job → overview → downloadable model.

**Code:** `pipeline.$pipeid.training.*` → `/settrain`, `/label` → `steps` train/semisupervised → `db` trainstat.

### Inference

Dashboard → Inference (+ optional Preprocess/Viz) → pick trained model → Tapis infer job → JSON results (+ viz if preprocess present).

**Code:** `pipeline.$pipeid.inference.*` → `/api/pipeline/.../inf/submit`.

### Preprocess

Images + shapefile + drone CSV → geo-tied crops on HPC.

**Code:** `preprocessing.data-col` → `/setpre`.

### Object detection (pipeline)

Patra model + classes → detections JSON on Tapis FS.

**Code:** `object_detector.configure` → configure/submit/status/download APIs → `steps.ObjectDetector`.

### Classifier

OD boxes + cropped reference patches → class labels.

**Code:** `classifier.*` + `Parth_contribution/dinov3_classifier.*` / `owlv2_classifier.*`.

### Shapefile / heatmap

Detection or residue JSON → grid polygons / maps.

**Code:** `shapefile.*` + heatmap APIs + `Parth_contribution/Custom-shapefile.*`.

---

## 10. Deploy / local run (from README)

1. Clone Tapis UI at pinned commit; apply `tapis.patch`
2. From `client/`: `npm install`; replace Tapis `downloadStream.js` with root `downloadStream.js`
3. Conda env from `harvest.yml` for Flask
4. Docker: `Dockerfile` / `dev.Dockerfile` → `entrypoint.sh` starts Remix + Flask

Env hint (`client/.env`):

```
VITE_SERVERLESS_DEPLOYMENT = "false"
VITE_TAPIS_BASE_URL = "https://icicleai.tapis.io"
```

DB credentials come from env vars expected by `db.py` (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`) — not shipped in this pack.

---

## 11. Interview talking points (nuances)

1. **Orchestrator, not trainer** — Harvest submits Tapis jobs; GPUs run Apptainer apps defined elsewhere (see `Parth_contribution/`).
2. **Two eras coexist** — Remix React is primary UI; Flask still has Jinja `templates/` and legacy `app.py`.
3. **Two pipeline models** — DB-backed pipelines (`db.py` + `flask_server.py`) vs older in-memory `PipelineManager`.
4. **Auth is Tapis JWT end-to-end** — browser cookies → Flask header → Tapis Jobs/Files/Vault.
5. **Control plane vs data plane** — Postgres for config/status; Tapis FS for imagery/models/results.
6. **Patra** supplies discoverable foundation models for OD/classifier UIs.
7. **HF gated models** need vault-stored tokens injected into job env at submit time.
8. **Hardcoded Flask base URL** in `utils.tsx` is an intentional deploy-time rewrite pattern.

---

## 12. Suggested reading order (for an AI or interviewer)

1. This file (`PROJECT_DATA_FLOW.md`)
2. `publicReadme.md` — product UX / tutorials
3. `Object-detection-readme.md` — few-shot OD depth
4. `client/package.json` + `harvest.yml` — exact deps
5. `client/app/utils/utils.tsx` — API/auth contract
6. `client/app/routes/dashboard.tsx` + `NewPipeline/`
7. `server/flask_server.py` — route surface
8. `server/db.py` — persistence / state machine
9. `server/steps.py` — how HPC jobs are built
10. `Parth_contribution/*.py` — what runs on the GPU node
11. `TESTING_GUIDE.md` + `server/tests/` — how behavior is verified

---

## 13. What this `Harvet/` pack includes vs excludes

**Included:** docs, Docker/conda, client package + routes + key components + utils/context, full Flask core modules, job_scripts Python, tests, Apptainer defs/scripts.

**Excluded (on purpose):** `node_modules/`, build outputs, `__pycache__`, logs, `.git/`, large `.sif` binaries, demo images, Storybook stories, secrets/token files.

Zip this folder and upload — an AI model can reconstruct product behavior, tech choices, and request flow from these files plus this document.
