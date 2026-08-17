# Object Detection Pipeline

A 7-step HPC-backed pipeline for few-shot object detection using class supports, SAM3-assisted annotation, and Tapis job execution.

---

## Home Page

![Home Page](./doc/images/home_page.png)

Create a new pipeline or search for an existing one:

- Enter a pipeline name
- Select jobs applicable for the pipeline
- Enter a Slurm account to be charged
- Click **Create New Job**

To resume existing work, search, filter, and re-order pipelines then click **Goto**.

![Create or Select Job](./doc/images/create-select-job.png)

---

## Pipeline Navigation Bar

A persistent **StepperStatusBar** appears at the top of every pipeline step, showing progress through all seven stages. Each step chip is clickable for direct navigation.

![Stepper Status Bar](./doc/images/status_bar/status_bar.png)

![Stepper Status Bar options](./doc/images/status_bar/status_bar_options.png) 

Right-clicking a step chip exposes two actions:
- **Get Status** — polls the Tapis job status and shows status, condition, and last message in a modal
![Stepper Status Bar - get status](./doc/images/status_bar/status_bar_get_status.png)
- **Get Tapis Logs** — fetches and displays `tapisjob.out` from the HPC run, with a clipboard copy button
![Stepper Status Bar - get applications logs](./doc/images/status_bar/status_bar_application_logs.png)
Step icons animate while a job is `IN_PROGRESS` and show check/cross icons on `COMPLETED`/`FAILED`.

---

## Step 1 — Image Annotator

**Route:** `/object-detection/image-annotator/:id`

![Annotator Interface](./doc/images/annotator/Annotator-initial.png)

The annotator is the primary tool for creating and managing ground-truth bounding boxes.

### File Explorer

![File Explorer](./doc/images/annotator/File-explorer.png)

- Select a compute system (Pitzer, Expanse, Ascend, Cardinal)
- Browse the remote filesystem or enter a file path directly
- Click **Get Images** to load thumbnails
- Click any image to open it in the canvas
- Select any image from the panel to display it in the canvas with its associated bounding boxes.

### Drawing Annotations

![Annotation Options](./doc/images/annotator/annotator.png)

Draw bounding boxes manually by clicking and dragging on the canvas, then assign a label.

### SAM3 Segmentation-Assisted Annotation

SAM3 offers two assisted annotation modes:

- **Single Click** — enter a label and click **Enter**, then click on an object (animal, plant, etc.) to auto-generate a bounding box.
![SAM3 single click](./doc/images/annotator/SAM3-single-click.png)
- **Text Prompt** — enter one or more comma-separated labels and press **Enter** to trigger prediction across the full image
![SAM3 single click](./doc/images/annotator/SAM3-text-prompt.png)

Both modes support **SAHI (Slicing Aided Hyper Inference)**: enable the SAHI toggle and set a `Patch Size` to run tiled inference on large images, significantly improving detection of small objects.

### Annotation Management

The right-side **Annotation Details** panel provides:

- **Multi-select** — select multiple bounding boxes simultaneously for bulk operations
- **Bulk label edit** — change the label on all selected annotations at once via a dialog
- **Flag system** — assign flags (e.g., *Needs Review*) to individual annotations; custom flag types can be added at runtime
- **Filtering panel** — filter visible annotations by confidence score (slider), active label, or flag type
- **NMS (Non-Maximum Suppression)** — remove duplicate overlapping boxes with a configurable IoU threshold

### Import, Save and Dwonload Annotations

![Import Annotations](./doc/images/annotator/import_annotations.png)

Import annotations from:
- A local file (browse)
- A remote Tapis filesystem path

![Save Annotations](./doc/images/annotator/save_annotations.png)

Export annotations to:
- A local file download
- A remote Tapis filesystem path (specify system and path in the Save modal)

![Download Annotations](./doc/images/annotator/download_annotations.png)

Both import and export support two file formats selectable via the **Format Switch**:
- **COCO JSON** — standard COCO bounding box format
- **Default JSON** — pipeline-native format

---

## Step 2 — Generate Class Supports

**Route:** `/object-detection/build-class-supports/:id`

![Generate Class Supports](./doc/images/class_supports/generate_class_support_heading.png)
![Generate Class Supports](./doc/images/class_supports/generate_class_support.png)

Class supports are embedding representations of each annotated object class, used as references during detection.

Configuration options:

| Field | Description |
|---|---|
| Job Name | Custom name for the Tapis HPC job |
| Proposer Models | One or more models from the Patra catalog (e.g., SAM3, OWLv2) |
| Embedder Models | One or more embedding models (e.g., OWLv2, DINOv3, BioClip) |
| Method | `Image`, `Text`, or `RPN` |
| Crop / Patch Sizes | Single integer or a list (e.g., `[2048, 1024, 512]`) to generate supports at multiple scales |
| Slurm Account | HPC account to charge |

### Patra Model Registry

Models are browsed from the live ICICLE AI Patra model catalog. Multi-select is supported. Clicking the info icon opens the full model card.

**Gated models:** If a selected model requires a Hugging Face token, the selector prompts for the token, stores it securely in Tapis Vault, and automatically injects it as `HF_TOKEN` into the job.

Click **Submit** to queue the job. The page displays the status of the most recently submitted job.

---

## Step 3 — Optimize Patch Size

**Route:** `/object-detection/optimize-patch-size/:id`

![Optimize Class Supports](./doc/images/class_supports/optimize_patch_size.png)

Visually compare ground-truth annotations vs. model predictions for each patch size submitted in Step 2.

- Use the **File Explorer** drawer to navigate the image directory and select images to review
- Click a result file on the right panel to load the predictions for that patch/crop size

### IoU Graph

![IoU Graph](./doc/images/class_supports/optimize_patch_size_graph.png)

A multi-series line chart plots IoU scores against patch size for all submitted crop sizes simultaneously, making it easy to identify the optimal scale.

Select the best patch size and proceed to the next step.

---

## Step 4 — Configure Detection Job

**Route:** `/object-detection/configure-detection-job/:id`

![Configure Query Image](./doc/images/proposals/configure_detection_job.png)
![Configure Query Image](./doc/images/proposals/configure_detection_job_2.png)

Defines the query images to run detection on and the models/parameters to use.

| Field | Description |
|---|---|
| Configuration Name | Name for this configuration snapshot |
| Query File Path | Path to a single image file or a directory |
| Proposer Models | Models used to generate object proposals |
| Embedder Models | Models used for similarity embedding |
| SAHI | Enable tiled inference; set Tile Size (px) and Overlap Ratio |
| Batch Size | Number of images per inference batch |
| Objectness Threshold | Minimum proposal score to keep |
| Similarity Threshold | Minimum class similarity score to keep |
| NMS IoU Threshold | IoU threshold for suppressing duplicate proposals |

### Configuration History

All previously saved configurations for this pipeline are listed in a right-side panel as cards showing models, thresholds, and SAHI settings. Clicking a card loads it into the form. Use **New Configuration** to start fresh without deleting existing ones.

Click **Submit** to queue the detection job on Tapis.

---

## Step 5 — Visualize Proposals (Optimize Objectness Threshold)

**Route:** `/object-detection/detection/:id`

![Optimize Objectness Threshold](./doc/images/proposals/visualize_proposals.png)

Review raw object proposals before classification to find the optimal objectness threshold.

- The right panel lists all generated proposal files from `outputDir/proposals/generated_boxes/`, each labeled with its proposer and embedder model names
- Select a file to load proposals for the current image
- Use the **File Explorer** drawer to navigate and select images (when the query path is a directory)
- Drag the objectness threshold slider to filter boxes in real time. Boxes below the threshold are hidden.

### Objectness Score Graph

![Objectness Score Graph](./doc/images/proposals/visualize_proposals_graph.png)

Toggle the graph view in the canvas toolbar to see a descending line chart of objectness scores vs. annotation index, helping identify a natural cutoff point.

Once the optimal threshold is found, click **Save** to store the objectness threshold and the corresponding tensor file path for use in classification.

---

## Step 6 — Configure Classification Job

**Route:** `/object-detection/configure-classification/:id`

![Configure classificaton job](./doc/images/classification/configure_classification_job.png)

This step maps proposal tensors to class support tensors and submits the classification job.

| Field | Description |
|---|---|
| Job Name | Custom name for the Tapis classification job |
| Proposal → Class Support Mappings | One or more pairs linking a proposal `.npz` tensor to a class support `.npz` tensor |
| Similarity Threshold | Minimum similarity score for a detection to be kept |
| Objectness Threshold | Pre-populated from the previous step; editable |

Use **Add Mapping** to create additional proposal↔class-support pairs (e.g., for multi-model or multi-class runs). Each mapping row can be removed individually.

Available tensor files are loaded dynamically from the Tapis output directories. The current query configuration card is shown for reference.

Click **Submit** to queue the classification job.

---

## Step 7 — Object Classification (Results)

**Route:** `/object-detection/classification/:id`

![classification Results](./doc/images/classification/visualize_classifications.png)

View the final detection and classification results.

- The right panel lists all result files from `outputDir/detections/`, each labeled with its similarity threshold
- Select a result file to overlay labeled bounding boxes on the selected image
- Use the **File Explorer** drawer to navigate images when the query path is a directory
- The active query configuration card is shown at the top of the panel

### Similarity Threshold Slider

Drag the slider to filter displayed boxes by similarity score in real time.

### Download Results

Click the **Download** icon to export results as:
- **COCO JSON** — standard format for downstream tools
- **Default JSON** — pipeline-native format

Results can be saved locally or written directly to a remote Tapis filesystem path.

---

## Infrastructure & Integrations

### Tapis HPC Jobs

All compute-intensive steps (class support generation, proposal generation, classification) are submitted as Tapis v3 jobs to HPC clusters (Pitzer, Expanse, Ascend, Cardinal). Job status is polled in real time and surfaced via the pipeline status bar.

### Tapis Vault

Sensitive credentials (e.g., Hugging Face API tokens for gated models) are stored securely in Tapis Vault per user and automatically injected into job submissions as environment variables.

### Patra Model Registry

Models for proposer and embedder roles are selected from the live ICICLE AI Patra model catalog. Full model cards are accessible in-app.

### SAM3 Inference Service

SAM3 segmentation runs against a configurable external inference service URL. Both single-click and text-prompt modes are supported, with optional SAHI tiling for large images.
