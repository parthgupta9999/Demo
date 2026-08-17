

# Harvest

  

Harvest is a tool designed to allow multiple types of stake holders in the digital agriculture space further their own unique goals from research to increases of the bottom line. Harvest allows for the creation of pipelines where users can preprocess their data, train models on HPC resources, infer on models to get insights on farm fields, and some visualizations to give an at a glance understand of what is happening on the field.

  

- Digital-Agriculture

  

# Tutorial

  

- The prerequisites to use Harvest are an Internet browser and contacting us at icicle_harvest@osu.edu for a trial account.  

- The two main use cases for Harvest are:

	- Train a model with or with out preprocessing

	- Infer on a dataset with a model with or without preprocessing and visualization of the results

- To start using Harvest upload the images that you wish to use Harvest on and then log into https://icicleai.tapis.io/#/ and click on Harvest on the sidebar.
 ![Alt text for image](https://icicle.osu.edu/media/image/2025-12-11/image.png)

----------------------------------------------------------------------------------------------------------------------------		

- **Training Use Case**

	- On the dashboard page select Training and preprocessing if desired.  **PLEASE NOTE DATA FOR TRAINING JOBS MUST BE IN SCRATCH**
	![Alt text for image](https://icicle.osu.edu/media/image/2025-04-29/taptrain.png)

	- Fill in the requested information all required fields will be blank and any field with a default value can be left alone or altered to have a desired effect.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-04-29/taptrainmodelsel.png)

		- **Traning System and Data location**:  are where the data is located on hpc resource.  If the user hits browse a file explorer like tool will pop up for them to locate files or they can type in the path.  Please note that the User must authenticate with the tapis systems or else the files will not show
	  -   **Learning Rate**: Adjust the rate at which the model weights are updated during training. This controls the step size in the gradient descent process.
    
	     -   **Batch Size**: Set the number of training examples utilized in one iteration. A smaller batch size can lead to a more refined training process but will take longer.
    
		-   **Number of Training Epochs**: Define the number of complete passes through the entire training dataset. More epochs can improve model accuracy but may lead to overfitting.
    
		-   **Number of GPUs Used**: Specify how many GPUs will be utilized during training. This setting is critical for optimizing training speed and resource allocation.
    
		-   **Number of Labeled Images Per Class**: Particularly relevant for semi-supervised learning, this parameter determines how many labeled images are needed to train the model for each class.
    
		-   **Training Algorithm**: Choose between different learning paradigms, such as Supervised Learning(requiring fully labeled data) or Semi-Supervised Learning (which combines a small amount of labeled data with a large amount of unlabeled data).
        - **Base Deep Learning Model**: Select the underlying model architecture. We provide Transformer-based models and CNNs such as variants of ResNet
	 
	- Depending on if the user opts to upload a labeled images json file or not the next step will be to use the labeler to label the a subset of images in order for the training to start

	- If a labeled images json is provided training will automatically start

	- format for labeled image json is as follows {"class1":[images...],"class2":[images...],...}
	- The labeler will first ask the user for their desired class labels type the desired labels one by one pressing the enter key in between examples of classes maybe "soil", "weed", "soybean", etc then hit the next button
	![Alt text for image](https://icicle.osu.edu/media/image/2025-04-29/tapsellabels.png)


	- A screen with images will appear and you will then need to drag and drop images into the box that you think exemplify the class label you have selected. For example if you have soil selected in the drop down you would drag images into the box that are soil. Once you have selected the required amount of images for each class you can hit the next button and the training will begin	![Alt text for image](https://icicle.osu.edu/media/image/2025-04-29/taplabeling.png)


	- After this you will be sent to an overview page while you wait for the training to take place please note this training could take a long time depending on queues and required compute time.
![Alt text for image](https://icicle.osu.edu/media/image/2025-04-29/tapoverview.png)
	- Once the training is done you will see that the model is downloadable from the overview page. This model will also show up as usable for inference when you start a inference job now that you have trained it

----------------------------------------------------------------------------------------------------------------------------

- **Inference Use Case**

	- On the Dashboard page select Inference and Preprocessing/Visualization if desired(Please note preprocessing is required for the visualization) 
![Alt text for image](https://icicle.osu.edu/media/image/2025-04-29/tapinfer.png)

	- Fill in requested information about your inference job. Please note for right now the only models available to users to infer on are models they trained themselves through the training process in Harvest.
	  - **Traning System and Data location**:  are where the data is located on hpc resource.  If the user hits browse a file explorer like tool will pop up for them to locate files or they can type in the path.  Please note that the User must authenticate with the tapis systems or else the files will not show
	  - **Inference Model Name**:  The name of the model created in the training step that you would like to use to infer upon
	  -  **Quantization and Inference Backend**:  These do not need to be changed normally and only change how the inference is done these can lead to lower accuracies if changed no reason.
![Alt text for image](https://icicle.osu.edu/media/image/2025-04-29/tapinfmodelsel.png)
	- After this is done you will be taken to an overview page while waiting for the inference job to complete. Please note this may take a while due to queues and required computation time.

	- Once the Inference step is done a json with the results will be available for download. If the user selected visualization they will also be able to proceed to the visualization.
![Alt text for image](https://icicle.osu.edu/media/image/2025-04-29/tapoverview.png)

----------------------------------------------------------------------------------------------------------------------------

- **Preprocessing**

	- It requires 3 inputs.

	- Image directory you wish to preprocess

	- Shape file of the plots you want to tie the images too (should be a directory)

	- csv file that contains drone data about pitch yaw roll along with gps coordinates that the images were taken at
	 ![Alt text for image](https://icicle.osu.edu/media/image/2025-04-30/tappreprocess.png)

----------------------------------------------------------------------------------------------------------------------------

- **Crop Images (Data preprocessing)** :

	- On the dashboard page, select "Crop Images".  **PLEASE NOTE DATA FOR TRAINING JOBS MUST BE IN SCRATCH**
	![Alt text for image](https://icicle.osu.edu/media/image/2025-07-25/screenshot-2025-07-25-1.34.55-pm.png)

	- Fill in all the requested information. All fields are required, and the job will not proceed if any are left blank.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-07-25/screenshot-2025-07-25-1.35.27-pm.png)
		- Training system : Select a training system (e.g., pitxer-tapis or expanse).
		- Source Image Directory : Define the directory containing the images to be cropped. Ensure there are a few sample images in the root directory.
			- After entering this information, click the "Load Images" button. This will load sample images into the bottom panel.
			![Alt text for image](https://icicle.osu.edu/media/image/2025-07-25/screenshot-2025-07-25-1.36.00-pm.png)
			- Click on one of the loaded images to open a modal with cropping functionality.
			![Alt text for image](https://icicle.osu.edu/media/image/2025-07-25/screenshot-2025-07-25-1.36.47-pm.png)
			- Crop the image as desired, then click "Close."
		- Destination Image Directory : Define the directory where the cropped images will be uploaded.

	- Click the "Submit" button. 

----------------------------------------------------------------------------------------------------------------------------

- **Extract frames from ARA-Harvest video stream (Data movement)** :

	- On the dashboard page, select "Extract Frames".
	![Alt text for image](https://icicle.osu.edu/media/image/2025-08-15/screenshot-2025-08-15-11.18.34-am.png)

	- Fill in all the requested information. All fields are required, and the job will not proceed if any are left blank.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-08-15/screenshot-2025-08-15-11.23.37-am.png)
		- Training system : Select a training system (e.g., pitxer-tapis or expanse).
		- Destination Image Directory : Specify the directory where the extracted frames will be saved.

	- Click the "Submit" button. 	

----------------------------------------------------------------------------------------------------------------------------


- **Visualization**

	- Requires that you run a Preprocessing step and a Inference step in the same pipeline.
![Alt text for image](https://icicle.osu.edu/media/image/2025-04-30/tapvis.png)

----------------------------------------------------------------------------------------------------------------------------

- **Object Detector:**

	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-21/od_dash.png)

	- Fill in all the requested information. All fields are required, and the job will not proceed if any are left blank.
	![Alt text for image](https://icicle.osu.edu/media/image/2026-04-17/od__1.png)

		- **Filesystem System**: Select a training system (e.g., expanse-tapis or pitzer-tapis).
		- **Select Model (Patra model card)**: Choose which detection backend to run (for example OWLv2, Grounding DINO, YOLOE, or SAM3). Each card shows model details; some models are **gated** on Hugging Face. If you pick a gated model, the UI will prompt you to provide or confirm a **Hugging Face access token** so the batch job can download weights; that token is stored securely for your account (vault) and is passed to the compute job only when needed.
		
		- **Input Path**: Define the directory containing the images to be analyzed. If the user hits browse, a file explorer–like tool will pop up so they can locate files, or they can type in the path. The user must authenticate with the Tapis systems or the files will not show.
		- **Object Classes**: Configure one or more classes to detect. For each class, provide:
			- **Class Name**: A descriptive name for the class (e.g., "plant", "weed", "crop").
			- **Search Terms**: Comma-separated terms that describe the objects you want to detect. These terms help the model ground detection to your concepts (behavior can vary slightly by model, but the same class/term configuration is used across backends).
		- **Confidence Threshold**: Set the minimum confidence score for detections (range: 0.01–1.0). Detections below this threshold are filtered out.

	- Click the **Submit Detection Job** button. This redirects to the progress page where you can monitor job status in real time.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-19/od_2.png)
	

	- Once the object detection job is complete, you will be redirected to the results page. Here you can:
		- Download the JSON results file containing all detected objects with bounding boxes, classes, and confidence scores.
		- View the output directory path where images are organized by detected class.
		- Access class-specific folders containing images where objects of that class were detected.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-19/od_3.png)

	- The output includes:
		- A JSON file with detection results including bounding box coordinates, class labels, and confidence scores.
		- Class-specific folders in the output directory, each containing images where objects of that class were detected.
		- Images may appear in multiple class folders if they contain objects from different classes.

	
----------------------------------------------------------------------------------------------------------------------------

- **Classifier:**

	- The classifier module works in two steps:
    ![Alt text for image](https://icicle.osu.edu/media/image/2026-04-17/oc__1.png)

	- **Step 1: Setup**

		- Fill in the initial configuration:
			- **Filesystem System**: Select a training system (e.g., expanse-tapis or pitzer-tapis).
			- **Select Model (Patra model card)**: Choose the classification backbone (for example DINOv3). Gated models require a **Hugging Face access token** via the same secure flow as object detection when applicable.
			
			- **Input JSON Path (Object Detector Output)**: Path to the JSON file from the object detector containing bounding boxes of detected objects.
			- **Input Images Directory**: Path to the directory containing the source images that were analyzed by the object detector.
			- **Number of Classes**: Specify how many different classes you want to classify (1–20).
			- For each class, provide:
				- **Class Name**: A descriptive name for the class (e.g., "healthy_plant", "diseased_plant", "weed").
				- **Source Image Path**: Path to a reference image containing an example of this class.
		- Paths, class count, and model selection are validated before you can continue. Your **model choice** is saved with the pipeline configuration so it persists into later steps.
		- Click **Next: Crop Reference Patches** to proceed to the cropping step.

	- **Step 2: Crop Reference Patches**
	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-19/cl_2.png)
		- For each class you defined, you will see the reference image you provided.
		- Click each image to open a cropping modal.
		- Crop the region of interest that best represents the class. This patch is used as a template for classification.
		- Navigate between classes with **Previous** and **Next**.
		- When you submit from this step, the client sends configuration in a way that **preserves** your saved model selection and paths (so the job matches what you set up in Step 1).
		- Once all classes have cropped patches, click **Submit Classification Job**.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-19/cl_3.png)

	- After submission, you will be redirected to the progress page to monitor job status in real time. 
	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-19/cl_4.png)
	

	- Once the classification job is complete, you will be redirected to the results page. Here you can:
		- Download the JSON results file with class labels and confidence scores for each detected object.
		- View the base output directory path where classified images are stored.
		- Access class-specific folders for images classified into each class.
		- View detailed results including original image names, detected classes, and confidence scores.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-19/cl_5.png)

	- The output includes:
		- A JSON file with classification results for each object from the input JSON.
		- Class-specific folders in the output directory.
		- If an image contains objects in multiple classes, it may be copied to each relevant class folder.

----------------------------------------------------------------------------------------------------------------------------

- **Shapefile Generation:**

	- On the dashboard, enable **Shapefile Generation** when you create a pipeline. **PLEASE NOTE DATA FOR TRAINING JOBS MUST BE IN SCRATCH**
	![Alt text for image](https://icicle.osu.edu/media/image/2025-08-13/selected_dash.png)

	- The shapefile step supports **two workflows** from one form: classic **detection-based** heatmaps (weed / object counts from detector or classifier JSON plus imagery), and **residue** heatmaps (coverage or residue metrics already summarized in a dedicated residue JSON). Use the **mode switch** at the top of the page—**Detection** or **Residue**—to pick which pipeline you are running. Switching modes updates labels, required fields, and downstream behavior (spray logic vs residue classes).
	- <PUT IMAGE HERE> *(Screenshot of the Detection | Residue segmented control and form.)*

	

	---

	### Detection mode (default)

	Use this when your JSON comes from the **Object Detector** or **Classifier** and you need to align detections with **GPS from images** in a directory.
	![Alt text for image](https://icicle.osu.edu/media/image/2026-04-17/sh__1a.png)
	- **Filesystem System**: Select the Tapis system (e.g., expanse-tapis). Browse paths only work after you authenticate to Tapis.
	- **Result JSON file**: JSON describing detections (image name, label, bounding boxes, etc.), in the format expected for georeferencing. Same general expectations as before: array of detection records tied to images with location metadata when you use camera calibration.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-21/json_ss.png)
	- **Images directory**: Required in Detection mode—the folder of source images whose names match the JSON and whose EXIF/GPS ties detections to the field.
	- **Grid Configuration**: **Grid Width** and **Grid Height** in feet define each polygon cell (defaults such as 30 ft are typical).
	- **Spray Level Configuration** (Detection only):
		- **Binary Mode** (default): each grid cell is spray **Yes** if it contains any detection for the chosen label, else **No**.
		- **Custom Spray Levels**: named levels with numeric thresholds on **detection counts** per cell. Names must be **unique**; thresholds must be **numeric** and **strictly increasing**. Add/remove levels as needed (at least one level remains).
	- **Camera Calibration** (optional, Detection only): when enabled, supply field of view (feet), optional GPS offsets (feet), and image width/height in pixels. Values must be positive numbers; grid/image integer fields must be whole numbers **> 0** where the form requires them.

	---

	### Residue mode

	![Alt text for image](https://icicle.osu.edu/media/image/2026-04-17/sh__1b.png)
	Use this when your input is a **residue-oriented JSON** (for example outputs that encode residue coverage or decision fields per record rather than the same detection+image workflow). In **Residue** mode the UI **does not** ask for an images directory, **custom spray levels**, or **camera calibration**—those options are tied to detection-based counting and are cleared when you switch to Residue so the form stays consistent with the job type.

	- **Residue JSON file**: Browse to the residue result JSON (same file-picker pattern as detection; label in the UI reads **Residue JSON file** in this mode).
	- **Grid Configuration**: still required—grid width and height in feet define how the field is tessellated for aggregation and visualization.
	- The backend records `generatorMode: residue` so the **heatmap and legend** use residue-style decisions (e.g., ordered categories such as **No_Data**, **Very_Low**, **Low**, **Medium**, **High**, **Very_High**) instead of binary/custom spray tiers from detection counts.

	---

	- After configuration, click **Start Generation**. You are taken to the **status** page, then automatically to **visualization** when the job finishes.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-08-12/3_status.png)

	- **Visualization**:
		- Lists JSON rows that have no matching image when the workflow needs image lookup (primarily relevant to **Detection** mode with an images directory).
		- Label dropdown and per-label shapefiles behave as before; **map coloring** follows **binary / custom spray** rules in Detection mode, and **residue level** coloring in Residue mode.
	![Alt text for image](https://icicle.osu.edu/media/image/2025-11-19/sh_4.png)

	- **Show Heatmap** loads polygons on the map. Use **+** / **–** to zoom.
	- **Spot Spraying Shapefile** and **Farm Area Shapefile** download the ZIPs for machinery use where applicable to your workflow.
	- ![Alt text for image](https://icicle.osu.edu/media/image/2026-02-19/shapefile_vis.png)

### Object Detection Pipeline

For detailed instructions on the Object Detection Pipeline, please refer to [Object-detection-readme.md](./Object-detection-readme.md).

Demo Link - You can access the demo of Harvest at the following link: [Demo](https://www.youtube.com/watch?v=RlM7ZrZvJqM)



# License

[![License](https://img.shields.io/badge/License-BSD_3--Clause-blue.svg)](https://opensource.org/licenses/BSD-3-Clause)

  
  

## Acknowledgements

  

*National Science Foundation (NSF) funded AI institute for Intelligent Cyberinfrastructure with Computational Learning in the Environment (ICICLE) (OAC 2112606)*
