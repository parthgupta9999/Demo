"""
Classes should have a run function that is what will be called and have any other info needed store in an attribute or computed from the pipeline/digid
"""

import os
import json
import base64
from os.path import exists
import pickle
import math
import requests
import time
import threading
import subprocess
import pathlib
import shutil

from flask import Flask, render_template, send_file, send_from_directory
from flask import request, redirect, url_for

from job_scripts.script_writer import *
from job_scripts.sbatch import *
from job_scripts.job_scheduler import JobScheduler

from db import *
from acl import *
import pipelines
from flask_server import patra_download_mc


userhome = os.getenv("HOME") + "/harvest/"

prefix = os.getenv("PASSENGER_BASE_URI")

# Token has read write access to the model repo so that new models can be saved there
GIT_TOKEN = os.getenv("GIT_TOKEN")

osc_systems = ["pitzer-tapis", "ascend-tapis", "cardinal-tapis", "ascend-static"]

SMART_LABELER_CLASS_SUPPORT_IMAGE = os.getenv("SMART_LABELER_CLASS_SUPPORT_IMAGE")
SMART_LABELER_PROPOSAL_GENERATION_IMAGE = os.getenv("SMART_LABELER_PROPOSAL_GENERATION_IMAGE")
SMART_LABELER_CLASSIFICATION_IMAGE = os.getenv("SMART_LABELER_CLASSIFICATION_IMAGE")

url = "https://icicleai.tapis.io/v3/jobs/submit"

class ExtractFrames:
    def __init__(self):
        # might need info later
        self.csv = ""
        self.shp = ""

    def __str__(self):
        return "Extract Frames"

    def run(digid, token):
        print("run extract frames")
        # sid = makesb("preprocessed.py", digid)
        # construct request
        set_step(digid, 1)
        # Load config from DB
        archsystem = get_pipeline_system(digid)
        archlocation, stream_url = get_extractframe_config(
            digid)  # destDir and url
        system = archsystem
        queue = "tapisGPUshared" if system == "expanse-tapis" else "gpu"
        print(f"system:  {archsystem}")
        print(f"archive location : {archlocation}")
        headers = {"X-Tapis-Token": token, "content-type": "application/json"}
        data = {
            "name": "extract-frames-from-stream",
            "appId": "extract-frames-from-stream",
            "appVersion": "1.1.0",
            "description": "Job to extract frames from a ARA-Harvest video stream.",
            "nodeCount": 1,
            "coresPerNode": 2,
            "memoryMB": 8000,
            "maxMinutes": 210,
            "execSystemId": archsystem,
            "execSystemLogicalQueue": queue,
            "archiveSystemId": f"{archsystem}",
            "archiveSystemDir": f"{archlocation}",

            "fileInputs": [
                {
                    "name": "container SIF",
                    "envKey": "sifpath",
                    "autoMountLocal": True,
                    "sourceUrl": "https://icicleai.tapis.io/v3/files/postits/redeem/17772bec-0a2d-476e-a212-b65adabfacdb-010",
                    "targetPath": "extract_frames.sif",
                }
            ],
            "parameterSet": {
                "appArgs": [
                    {"name": "Destination Directory", "arg": "--destDir"},
                    {"name": "Destination value", "arg": "/output"},
                ],
                "schedulerOptions": [
                    {"arg": "-G 1", "name": "gpu_per_node"},
                    {"name": "slurm account",
                        "arg": f"-A {get_slurmaccount(digid)}"},
                    {"name": "job name", "arg": "--job-name=extract-frames"},
                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": "--bind $PWD/output:/output",
                    }
                ],
                "envVariables": [
                    #  extractor reads RTSPS_URL; set it from the UI payload.
                    {"key": "RTSPS_URL", "value": stream_url},
                    {"key": "RESULTS_BASENAME", "value": "results"}
                ],
                "archiveFilter": {"includeLaunchFiles": False},
            },
        }

        if system in osc_systems:
            data.update({
                "execSystemExecDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemInputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemOutputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}/output",
            })
        # send request
        print(f"body: {data}")
        res = requests.post(url, data=json.dumps(data), headers=headers)

        print(str(res))
        print(str(res.text))
        # get jobid
        sid = res.json()["result"]["uuid"]
        # sid = 0
        print(sid)
        set_extractframejob(digid, sid)
        set_step(digid, 2)

        start_retry_thread(
            digid,
            token,
            data,
            headers,
            "ExtractFrames",
            get_extractframejob,
            set_extractframejob,
        )
        set_percentcomplete(digid, "extractframe", 50)
        return sid


class Preprocess:
    def __init__(self):
        # might need info later
        self.csv = ""
        self.shp = ""

    def __str__(self):
        return "Preprocessing"

    def run(digid, token):
        print("run preprocess")
        # sid = makesb("preprocessed.py", digid)
        # construct request
        set_step(digid, 3)
        archsystem, archlocation = get_tapis_system_file(get_jobdir(digid))
        print(f"system:  {archsystem}")
        print(archlocation)
        shp = get_shp(digid)
        if shp[-1] == "/":
            print("test")
            shp = shp[:-1]
            shp = shp[shp.rfind("/", 1) + 1:]
        else:
            shp = shp[shp.rfind("/") + 1:]
        print(f"shapefile: {shp}")

        headers = {"X-Tapis-Token": token, "content-type": "application/json"}
        pdata = {
            "name": "harvest-preprocess-test1",
            "appId": "harvest-preprocess-yuan1374",
            "appVersion": "0.3.6",
            "description": "Test job submission for harvest-preprocess",
            "nodeCount": 1,
            "coresPerNode": 28,
            "memoryMB": 100000,
            "maxMinutes": 210,
            "execSystemId": "expanse-tapis",
            "execSystemLogicalQueue": "tapisGPUshared",
            "archiveSystemId": archsystem,
            "archiveSystemDir": archlocation,
            "fileInputs": [
                {
                    "name": "dataset",
                    "description": "dataset",
                    "envKey": "dataset",
                    "autoMountLocal": True,
                    "sourceUrl": get_data_dir(digid),
                    "targetPath": "test/dataset",
                    "notes": {},
                },
                {
                    "name": "shp",
                    "description": "shp",
                    "envKey": "shp",
                    "autoMountLocal": True,
                    "sourceUrl": "tapis://" + archsystem + get_shp(digid),
                    "targetPath": f"test/{shp}",
                    "notes": {},
                },
                {
                    "name": "sif",
                    "description": "sif",
                    "envKey": "sif",
                    "autoMountLocal": True,
                    "sourceUrl": "https://icicleai.tapis.io/v3/files/postits/redeem/86abf9eb-2978-423e-a636-a952bd3837ce-010",
                    "targetPath": "preprocess.sif",
                    "notes": {},
                },
                {
                    "name": "csv",
                    "description": "csv",
                    "envKey": "csv",
                    "autoMountLocal": True,
                    "sourceUrl": "tapis://" + archsystem + get_csv(digid),
                    "targetPath": "test/csv.csv",
                    "notes": {},
                },
            ],
            "parameterSet": {
                "schedulerOptions": [
                    {"arg": "-G 1", "name": "constraint"},
                    {"arg": f"-A {get_slurmaccount(digid)}",
                     "name": "slurm account"},
                    {
                        "arg": "--job-name=python_1n_1ppn_2024_09_11_11_23_24",
                        "name": "job_name",
                    },
                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": "--bind $PWD/test:/test,$PWD/output:/output",
                    }
                ],
                "envVariables": [
                    #                    {
                    #                        "key": "LD_LIBRARY_PATH",
                    #                        "value": "/cuda/lib64",
                    #                    },
                    {
                        "key": "CSV_FILE",
                        "value": "/test/csv.csv",
                    },
                    {
                        "key": "SHAPE_FILE",
                        "value": f"/test/{shp}/{shp}.shp",
                    },
                    {
                        "key": "INPUT_DIR",
                        "value": "/test/dataset",
                    },
                ],
                "archiveFilter": {"includeLaunchFiles": False},
            },
        }
        # send request
        res = requests.post(url, data=json.dumps(pdata), headers=headers)

        # get jobid
        print(str(res))
        print(str(res.text))
        sid = res.json()["result"]["uuid"]
        print(
            "---------------------------------per process job ---------------------------------------------------"
        )
        # sid = 0
        print(sid)
        # TODO change the training data dir

        set_preprocessjob(digid, sid)
        set_step(digid, 4)
        vdata = None
        if get_vis(digid):
            print("in vis")
            vdata = {
                "name": "harvest-preprocess-test1",
                "appId": "harvest-visualization",
                "appVersion": "0.2.9",
                "description": "Test job submission for harvest-preprocess",
                "nodeCount": 1,
                "coresPerNode": 32,
                "memoryMB": 100000,
                "maxMinutes": 300,
                "execSystemId": "expanse-tapis",
                "execSystemLogicalQueue": "tapisShared",
                "archiveSystemId": archsystem,
                "archiveSystemDir": archlocation,
                "fileInputs": [
                    {
                        "name": "dataset",
                        "description": "dataset",
                        "envKey": "dataset",
                        "autoMountLocal": True,
                        "sourceUrl": get_data_dir(digid),
                        "targetPath": "inputdir",
                        "notes": {},
                    },
                    {
                        "name": "shp",
                        "description": "shp",
                        "envKey": "shp",
                        "autoMountLocal": True,
                        "sourceUrl": "tapis://" + archsystem + get_shp(digid),
                        "targetPath": f"{shp}",
                        "notes": {},
                    },
                ],
                "parameterSet": {
                    "schedulerOptions": [
                        {
                            "arg": f"-A {get_slurmaccount(digid)}",
                            "name": "slurm account",
                        },
                        {
                            "arg": "--job-name=python_1n_1ppn_2024_09_11_11_23_24",
                            "name": "job_name",
                        },
                    ],
                    "archiveFilter": {"includeLaunchFiles": False},
                },
            }
            res = requests.post(url, data=json.dumps(vdata), headers=headers)
            print(str(res))
            print(str(res.text))
            sid = res.json()["result"]["uuid"]
            print(
                "---------------------------------visualization job ---------------------------------------------------"
            )
            set_vis_job(digid, sid)

        retry_thread = threading.Thread(
            target=retry_preprocessing_jobs,
            args=(digid, token, pdata, vdata, headers),
            daemon=True,
        )
        retry_thread.start()
        print(
            f"Started background retry thread for preprocessing pipeline {digid}")
        set_percentcomplete(digid, "preprocess", 50)

        return sid


def retry_preprocessing_jobs(digid, token, pdata, vdata, headers):
    print(
        f"Starting background retry logic for preprocessing pipeline {digid}")
    for retry in range(3):
        print(f"Retry {retry + 1}/3: Waiting 400 seconds...")
        time.sleep(400)
        print(f"Retry {retry + 1}/3: Checking job status...")

        try:
            uuid = get_preprocessjob(digid)
            print(f"Checking preprocessing job UUID: {uuid}")
            status_response = requests.get(
                f"https://icicleai.tapis.io/v3/jobs/{uuid}", headers=headers
            )
            preprocess_status = status_response.json()["result"]["status"]
            print(f"Preprocessing job status: {preprocess_status}")

            vis_status = None
            if get_vis(digid):
                uuid = get_vis_job(digid)
                if uuid and uuid != "0":
                    print(f"Checking visualization job UUID: {uuid}")
                    status_response = requests.get(
                        f"https://icicleai.tapis.io/v3/jobs/{uuid}", headers=headers
                    )
                    vis_status = status_response.json()["result"]["status"]
                    print(f"Visualization job status: {vis_status}")
                else:
                    print("No valid visualization job found")

            if preprocess_status == "FAILED":
                print(f"Preprocessing job failed, resubmitting...")
                res = requests.post(
                    url,
                    data=json.dumps(pdata),
                    headers=headers,
                )
                sid = res.json()["result"]["uuid"]
                print(f"Preprocessing job resubmitted with UUID: {sid}")
                set_preprocessjob(digid, sid)

            if vis_status and vis_status == "FAILED" and vdata:
                print(f"Visualization job failed, resubmitting...")
                res = requests.post(
                    url,
                    data=json.dumps(vdata),
                    headers=headers,
                )
                sid = res.json()["result"]["uuid"]
                print(f"Visualization job resubmitted with UUID: {sid}")
                set_vis_job(digid, sid)

            if get_vis(digid):
                if preprocess_status in [
                    "RUNNING",
                    "ARCHIVING",
                    "FINISHED",
                ] and vis_status in ["RUNNING", "ARCHIVING", "FINISHED"]:
                    print(
                        f"Both jobs are in good state ({preprocess_status}, {vis_status}), killing retry thread"
                    )
                    return
            else:
                if preprocess_status in ["RUNNING", "ARCHIVING", "FINISHED"]:
                    print(
                        f"Preprocessing job is in good state ({preprocess_status}), killing retry thread"
                    )
                    return

        except Exception as e:
            print(f"Error checking job status on retry {retry + 1}: {str(e)}")

    print(
        f"Background retry logic completed for preprocessing pipeline {digid}")


def retry_single_job(
    digid, token, job_data, headers, job_type, get_job_func, set_job_func
):
    print(f"Starting background retry logic for {job_type} pipeline {digid}")
    for retry in range(3):
        print(f"Retry {retry + 1}/3: Waiting 400 seconds...")
        time.sleep(400)
        print(f"Retry {retry + 1}/3: Checking job status...")

        try:
            uuid = get_job_func(digid)
            print(f"Checking {job_type} job UUID: {uuid}")
            status_response = requests.get(
                f"https://icicleai.tapis.io/v3/jobs/{uuid}", headers=headers
            )
            job_status = status_response.json()["result"]["status"]
            print(f"{job_type} job status: {job_status}")

            if job_status == "FAILED":
                print(f"{job_type} job failed, resubmitting...")
                res = requests.post(
                    url,
                    data=json.dumps(job_data),
                    headers=headers,
                )
                sid = res.json()["result"]["uuid"]
                print(f"{job_type} job resubmitted with UUID: {sid}")
                set_job_func(digid, sid)

            if job_status in ["RUNNING", "ARCHIVING", "FINISHED"]:
                print(
                    f"{job_type} job is in good state ({job_status}), killing retry thread"
                )
                return

        except Exception as e:
            print(
                f"Error checking {job_type} job status on retry {retry + 1}: {str(e)}"
            )

    print(f"Background retry logic completed for {job_type} pipeline {digid}")


def start_retry_thread(
    digid, token, job_data, headers, job_type, get_job_func, set_job_func
):
    retry_thread = threading.Thread(
        target=retry_single_job,
        args=(digid, token, job_data, headers,
              job_type, get_job_func, set_job_func),
        daemon=True,
    )
    retry_thread.start()
    print(f"Started background retry thread for {job_type} pipeline {digid}")

class ImageCrop:
    def __init__(self):
        # might need info later
        self.csv = ""
        self.shp = ""

    def __str__(self):
        return "Crop Images"

    def run(digid, token, body):
        print("run img-crop")
        # sid = makesb("preprocessed.py", digid)
        # construct request
        set_step(digid, 5)
        archsystem, archlocation = get_tapis_system_file(get_jobdir(digid))
        print(f"system:  {archsystem}")
        archlocation = f'{body["output_path"]}'
        print(archlocation)
        headers = {"X-Tapis-Token": token, "content-type": "application/json"}
        system = body["systemId"]
        queue = "tapisShared" if system == "expanse-tapis" else "cpu" if system in [
            "ascend-tapis", "cardinal-tapis"] else "cpu"

        data = {
            "name": "image-extract-perspective-new",
            "appId": "image-extract-perspective-4",
            "appVersion": "1.0.0",
            "description": "Test job for image croping",
            "nodeCount": 1,
            "coresPerNode": 2,
            "memoryMB": 8000,
            "maxMinutes": 210,
            "execSystemId": f'{system}',
            "execSystemLogicalQueue": f'{queue}',
            "archiveSystemId": f"{archsystem}",
            "archiveSystemDir": f"{archlocation}",
            "fileInputs": [
                {
                    "name": "container SIF",
                    "envKey": "sifpath",
                    "autoMountLocal": True,
                    "sourceUrl": "https://icicleai.tapis.io/v3/files/postits/redeem/ceb3b7a1-66a2-44bd-95e9-192ec40711d3-010",
                    "targetPath": "extract-perspective.sif",
                },
                {
                    "name": "source",
                    "envKey": "IMG_DIR",
                    "autoMountLocal": True,
                    "sourceUrl": f'tapis://{body["systemId"]}/{body["input_path"]}',
                    "targetPath": "workdir",
                },
            ],
            "parameterSet": {
                "appArgs": [
                    {"name": "Input path", "arg": "--input_path"},
                    {"name": "input value", "arg": "/workdir"},
                    {"name": "output path", "arg": "--output_path"},
                    {"name": "output value", "arg": "/output"},
                    {"name": "points", "arg": "--points"},
                    {"name": "points value", "arg": f'{body["points"]}'},
                ],
                "schedulerOptions": [
                    {"name": "slurm account",
                        "arg": f"-A {get_slurmaccount(digid)}"},
                    {"name": "job name", "arg": "--job-name=extract-perspective"},
                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": f"--bind $PWD/output:/output,$PWD/workdir:/workdir",
                    }
                ],
                "envVariables": [],
                "archiveFilter": {"includeLaunchFiles": False},
            },
        }
        if system in osc_systems:
            data.update({
                "execSystemExecDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemInputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemOutputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}/output",
            })
        # send request
        print(f"body: {data}")
        res = requests.post(url, data=json.dumps(data), headers=headers)

        print(str(res))
        print(str(res.text))
        # get jobid
        sid = res.json()["result"]["uuid"]
        # sid = 0
        print(sid)
        set_imgcropjob(digid, sid)
        set_step(digid, 6)

        start_retry_thread(
            digid, token, data, headers, "ImageCrop", get_imgcropjob, set_imgcropjob
        )
        set_percentcomplete(digid, "imgcrop", 50)

        return sid


class Semisupervised:
    def __init__(self):
        # might need info later
        self.sid = 0

    def __str__(self):
        return "Training"

    def run(self, digid, token, user):
        # sid = makesb("semi-supervised.py", digid)
        # set_trainingjob(digid, sid)
        # set_step(digid, 4)
        print("run train")
        # sid = makesb("preprocessed.py", digid)
        # construct request
        set_step(digid, 7)
        args = " "
        if "regression" in get_trainingargs(digid):
            args = "/app/regression_train_ddp_new.py --task regression --data_dir /app/workingdir ".format(
                data=get_jobdir(digid)
            )
        else:
            args = "/app/ssl_trainer.py --task classification --dataset /app/workingdir ".format(
                data=get_jobdir(digid)
            )
        args += get_trainingargs(digid)

        archsystem, archlocation = get_tapis_system_file(get_jobdir(digid))
        datasystem, datalocation = get_tapis_system_file(get_data_dir(digid))
        print(archsystem)
        print(archlocation)
        set_acl(user, token, archsystem, archlocation)
        print("next")
        set_acl(user, token, datasystem, datalocation, data=True)
        set_training_model(digid, get_jobdir(digid))
        headers = {
            "X-Tapis-Token": get_harvest_token(),
            "content-type": "application/json",
        }

        data = {
            "name": "harvest-training-test1",
            "appId": "harvest-train",
            "appVersion": "0.2.6",
            "description": "Test job submission for harvest-train",
            "memoryMB": 92160,
            "coresPerNode": 16,
            "maxMinutes": 300,
            "nodeCount": int(math.ceil(get_gpus(digid) / 4.0)),
            "execSystemId": "expanse-tapis",
            "execSystemLogicalQueue": "tapisGPU",
            "archiveSystemId": archsystem,
            "archiveSystemDir": archlocation,
            "fileInputs": [
                {
                    "name": "dataset",
                    "description": "dataset",
                    "envKey": "dataset",
                    "autoMountLocal": True,
                    "sourceUrl": get_data_dir(digid),
                    "targetPath": "dataset",
                    "notes": {},
                },
                {
                    "name": "workdir",
                    "description": "workdir",
                    "envKey": "workdir",
                    "autoMountLocal": True,
                    "sourceUrl": "tapis://" + get_jobdir(digid),
                    "targetPath": "workingdir",
                    "notes": {},
                },
            ],
            # workingdir will not be needed since it will all be in job space and then archived over
            "parameterSet": {
                "schedulerOptions": [
                    {"arg": "--gpus " +
                        str(get_gpus(digid)), "name": "number of gpus"},
                    {"arg": f"-A {get_slurmaccount(digid)}",
                     "name": "slurm account"},
                    {
                        "arg": "--job-name=python_1n_1ppn_2024_09_11_11_23_24",
                        "name": "job_name",
                    },
                    #    {"arg": "--cpus-per-gpu=8", "name": "cpu_per_gpu"},
                    #    {"arg": "--ntasks-per-gpu=1", "name": "gpu_per_task"},
                ],
                "envVariables": [
                    {
                        "key": "PREPROCESS_WORKING_DIR",
                        # "value": "${JobWorkingDir}/jobs/${JobUUID}",
                        "value": "$PWD/workingdir",
                    },
                    {
                        "key": "DATASET_DIR",
                        "value": "$PWD/dataset",
                        #    "value": "${JobWorkingDir}/jobs/${JobUUID}/dataset",
                    },
                    {"key": "TRAINER_PARAMS", "value": args},
                    {
                        "key": "PPN",
                        "value": "$SLURM_GPUS_ON_NODE",
                    },
                ],
                "archiveFilter": {"includeLaunchFiles": False},
            },
        }
        # send request
        res = requests.post(url, data=json.dumps(data), headers=headers)

        # get jobid
        print(str(res))
        print(str(res.text))
        sid = res.json()["result"]["uuid"]
        # sid = 0
        print(sid)
        set_trainingjob(digid, sid)
        set_step(digid, 8)

        start_retry_thread(
            digid,
            token,
            data,
            headers,
            "Semisupervised",
            get_trainingjob,
            set_trainingjob,
        )

        set_percentcomplete(digid, "training", 51)
        return sid

    def script(self, digid):
        miniconda = "/users/PAS2699/harvesttest/miniconda3/bin/activate"
        curation = "python /users/PAS2699/harvesttest/harvest/data_curation.py --dataset {dataset} --workingdir {workingdir}".format(
            dirname=get_jobdir(digid),
            ppn=1,
            home="/home/harvest/harvest",
            workingdir=get_jobdir(digid),
            conda=miniconda,
            dataset=get_data_dir(digid),
        )
        args = " "
        if "regression" in get_trainingargs(digid):
            args = "regression_train_ddp_new.py --task regression --data_dir {data} ".format(
                data=get_jobdir(digid)
            )
        else:
            args = "ssl_trainer.py --task classification --dataset {data} ".format(
                data=get_jobdir(digid)
            )
        args += get_trainingargs(digid)
        script = """
conda info
{cur}
#if [ "$#" -ne 1 ];
#then
#    echo "Usage: $0 Please specifiy num_procs_per_node";
#    exit;
#fi;


num_procs_per_node={ppn}
nodes=$(scontrol show hostnames $SLURM_JOB_NODELIST)
echo $nodes
nodes_array=($nodes)
num_nodes=${{#nodes_array[@]}}
head_node=${{nodes_array[0]}}
num_procs_per_node={ppn}

head_node_ip=$(hostname --ip-address)
node_counter=1

echo head_node: $head_node
echo Node IP: $head_node_ip
echo Num_nodes: $num_nodes
echo Num_procs_per_node: $num_procs_per_node


for i in $nodes
do
    if [ $node_counter -eq $num_nodes ]
    then
        echo Enter: $i
        ssh ${{i}} "module load gcc cuda; \
        {conda}; \
        conda activate harvest; \
        torchrun \
        --nnodes $num_nodes \
        --node_rank=${{node_counter}} \
        --nproc_per_node $num_procs_per_node \
        --rdzv_id 456 \
        --rdzv_backend c10d \
        --rdzv_endpoint $head_node_ip:29511 \
        {home}/harvest/{args} \
        --logs-path {workingdir}/multinode_expt.csv \
        --config-json-save-path {userhome}/models/{digid}.json \
        --model-save-path {workingdir}/{digid}.pth" 

    else
        echo Entering $i
        ssh ${{i}} "module load gcc cuda; \
        {conda}; \
        conda activate harvest; \
        torchrun \
        --nnodes $num_nodes \
        --node_rank=${{node_counter}} \
        --nproc_per_node $num_procs_per_node \
        --rdzv_id 456 \
        --rdzv_backend c10d \
        --rdzv_endpoint $head_node_ip:29511 \
        {home}/harvest/{args} \
        --logs-path {workingdir}/multinode_expt.csv \
        --config-json-save-path {userhome}/models/{digid}.json \
        --model-save-path {workingdir}/{digid}.pth" &
    fi
    node_counter=$(($node_counter + 1))
    
done


""".format(
            dirname=get_jobdir(digid),
            args=args,
            ppn=1,
            home="/users/PAS2699/harvesttest/",
            workingdir=get_jobdir(digid),
            conda=miniconda,
            dataset=get_data_dir(digid),
            cur=curation,
            userhome=userhome,
            digid=digid,
        )
        return script


def get_lcounter(digid):
    f = open(get_jobdir(digid) + "/labelled_image_info.json")
    pictures = eval(f.read())
    labels = pictures.keys()
    f.close()
    return len(labels)


def pics_needed(digid):
    # get pipeline and parse pipeline.args for the amount of labels needed.
    picsneeded = ""
    for arg in get_trainingargs(digid):
        if "labels-per-class" in arg:
            picsneeded = int(arg.split(" ")[1])
    return picsneeded


def makesb(script, digid):
    sid = ""
    data_dir = get_data_dir(digid)
    application_full_path = "python"
    args = ""
    ppn = 1  # one gpu per node
    num_nodes = 1
    app_args = []
    if script == "semi-supervised.py":
        for x in get_trainingargs(digid):
            args += str(x) + " "
        app_args = [
            script,
            "--data {0} --job-id {1} {2} --home {3}".format(
                data_dir, digid, args, get_jobdir(digid)
            ),
        ]
        num_nodes = get_gpus(digid)  # /ppn
    install_locations = " "

    is_gpu = True
    spack_env = ""
    # workspace_dir = os.getenv("HOME") + "/" + digid
    # working_directory = os.getenv("HOME") + "/" + digid
    workspace_dir = get_jobdir(digid)
    working_directory = get_jobdir(digid)
    scr = ""
    if script == "preprocessed.py":
        scr = Preprocess().script(digid)
    elif script == "semi-supervised.py":
        scr = Semisupervised().script(digid)
    elif script == "vis.py":
        scr = Visualization.script(digid)

    sbatch_script, working_directory, output_file = create_script(
        application_full_path,
        app_args,
        install_locations,
        num_nodes,
        ppn,
        is_gpu,
        spack_env,
        workspace_dir,
        working_directory,
        pipescript=scr,
    )
    job_id = None
    try:
        sid = launch_job(sbatch_script, working_directory)
        print(sid)
    except Exception as ex:
        print("Failed to launch job")
        print(ex)
    return sid


class Inference:
    def run(self, digid, token):
        model_path = get_inf_model(digid)
        set_step(digid, 9)
        print(f"dig id is {digid}")
        headers = {"X-Tapis-Token": token, "content-type": "application/json"}
        archsystem, archlocation = get_tapis_system_file(get_jobdir(digid))
        data = {
            "name": "harvest-inference-test1",
            "appId": "harvest-inference",
            "execSystemId": "expanse-tapis",
            "execSystemLogicalQueue": "tapisGPUshared",
            "archiveSystemId": archsystem,
            "archiveSystemDir": archlocation,
            "appVersion": "0.1.7",
            "description": "Test job submission for harvest-preprocess",
            "nodeCount": 1,
            "coresPerNode": 8,
            "memoryMB": 64000,
            "maxMinutes": 210,
            "fileInputs": [
                {
                    "name": "data",
                    "description": "data",
                    "envKey": "data",
                    "autoMountLocal": True,
                    "sourceUrl": get_inf_data(digid),
                    "targetPath": "data",
                    "notes": {},
                },
                {
                    "name": "model json",
                    "description": "model json",
                    "envKey": "model",
                    "autoMountLocal": True,
                    "sourceUrl": "tapis://" + model_path + "/model-config.json",
                    "targetPath": "workdir/models/saved_model.json",
                    "notes": {},
                },
                {
                    "name": "model pth",
                    "description": "model pth",
                    "envKey": "modelpth",
                    "autoMountLocal": True,
                    "sourceUrl": "tapis://" + model_path + "/saved_model.pth",
                    "targetPath": "workdir/models_convert/saved_model.pth",
                    "notes": {},
                },
                {
                    "name": "sif path",
                    "description": "sif path",
                    "envKey": "sifpath",
                    "autoMountLocal": True,
                    "sourceUrl": "https://icicleai.tapis.io/v3/files/postits/redeem/c4db6fc3-67fb-4bd0-aaab-0d97b0b2fd50-010",
                    "targetPath": "inf.sif",
                    "notes": {},
                },
            ],
            "parameterSet": {
                "schedulerOptions": [
                    {"arg": "-G 1", "name": "gpu_per_node"},
                    {"arg": f"-A {get_slurmaccount(digid)}",
                     "name": "slurm account"},
                    {
                        "arg": "--job-name=python_1n_1ppn_2024_09_11_11_23_24",
                        "name": "job_name",
                    },
                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": "--bind $CUDAHOME:/cuda,$PWD/output:/out",
                    }
                ],
                "envVariables": [
                    {"key": "WORKDIR", "value": "$PWD/workdir"},
                    {"key": "DATADIR", "value": "$PWD/data"},
                ],
                "archiveFilter": {"includeLaunchFiles": False},
            },
        }

        # send request
        res = requests.post(url, data=json.dumps(data), headers=headers)
        print(res.json())
        sid = res.json()["result"]["uuid"]
        print(sid)
        set_inferencejob(digid, sid)
        set_step(digid, 10)

        start_retry_thread(
            digid, token, data, headers, "Inference", get_inferencejob, set_inferencejob
        )
        set_percentcomplete(digid, "inference", 50)


class Heatmap:
    def run(self, digid, token):
        TAPIS_SUBMIT = url
        
       
        config = get_shapefile_config(digid)
        if not config or len(config) < 7:
            raise ValueError(f"Missing shapefile config for pipeline {digid}")

        json_path, img_dir, grid_width, grid_height, spray_mode, spray_levels, spray_thresholds = config[:7]
        generator_mode = config[7] if len(config) > 7 and config[7] else "detection"
        fov_width_ft = config[8] if len(config) > 8 else 29.0
        fov_height_ft = config[9] if len(config) > 9 else 22.0
        gps_offset_x_ft = config[10] if len(config) > 10 else 0.0
        gps_offset_y_ft = config[11] if len(config) > 11 else 0.0
        image_width_px = config[12] if len(config) > 12 else 4000
        image_height_px = config[13] if len(config) > 13 else 3000

        job_uri = get_jobdir(digid)
        if not job_uri:
            raise ValueError(f"No jobdir configured for pipeline {digid}")
        system_id, _ = get_tapis_system_file(get_jobdir(digid))
        archsystem, archlocation = get_tapis_system_file(job_uri)

        def to_tapis_uri(system_id, file_path):
            return f"tapis://{system_id}/{file_path}"

        mode_arg = "residue" if generator_mode == "residue" else "weed"

        app_args = [
            {"name": "mode flag", "arg": "--mode"},
            {"name": "mode value", "arg": mode_arg},
            {"name": "json flag", "arg": "--json"},
            {"name": "json file", "arg": "/result.json"},
            {"name": "outdir flag", "arg": "--outdir"},
            {"name": "outdir dir", "arg": "/output/heatmap_output"},
            {"name": "grid width", "arg": "--grid-width"},
            {"name": "grid width value", "arg": str(grid_width)},
            {"name": "grid height", "arg": "--grid-height"},
            {"name": "grid height value", "arg": str(grid_height)},
        ]

        file_inputs = [
            {
                "name": "container SIF",
                "envKey": "sifpath",
                "autoMountLocal": True,
                "sourceUrl": "https://icicleai.tapis.io/v3/files/postits/redeem/b93dd928-de48-4c73-a68d-72392f98015e-010",
                "targetPath": "Custom-shapefile-generator.sif",
            },
            {
                "name": "inference JSON",
                "envKey": "result",
                "autoMountLocal": True,
                "sourceUrl": to_tapis_uri(system_id, json_path),
                "targetPath": "result.json",
            },
        ]

        container_bind = "--bind $PWD/output:/output,$PWD/result.json:/result.json"

        if generator_mode == "detection":
            if not img_dir:
                raise ValueError("img_dir is required for detection heatmap generation")

            file_inputs.append(
                {
                    "name": "images",
                    "envKey": "IMG_DIR",
                    "autoMountLocal": True,
                    "sourceUrl": to_tapis_uri(system_id, img_dir),
                    "targetPath": "images",
                }
            )
            container_bind = "--bind $PWD/output:/output,$PWD/images:/images,$PWD/result.json:/result.json"
            app_args.extend(
                [
                    {"name": "imgdir flag", "arg": "--imagedir"},
                    {"name": "imgdir dir", "arg": "/images"},
                    {"name": "spray mode", "arg": "--spray-mode"},
                    {"name": "spray mode value", "arg": spray_mode if spray_mode in ("binary", "custom") else "binary"},
                ]
            )

            if spray_mode == "custom" and spray_levels and spray_thresholds:
                if len(spray_levels) != len(spray_thresholds):
                    raise ValueError(f"Number of spray levels ({len(spray_levels)}) must match number of thresholds ({len(spray_thresholds)})")
                app_args.append({"name": "spray levels flag", "arg": "--spray-levels"})
                for level in spray_levels:
                    app_args.append({"name": f"spray level {level}", "arg": str(level)})
                app_args.append({"name": "spray thresholds flag", "arg": "--spray-thresholds"})
                for threshold in spray_thresholds:
                    app_args.append({"name": f"spray threshold {threshold}", "arg": str(threshold)})

            app_args.extend(
                [
                    {"name": "fov width flag", "arg": "--fov-width-ft"},
                    {"name": "fov width value", "arg": str(fov_width_ft)},
                    {"name": "fov height flag", "arg": "--fov-height-ft"},
                    {"name": "fov height value", "arg": str(fov_height_ft)},
                    {"name": "offset x flag", "arg": "--gps-offset-x-ft"},
                    {"name": "offset x value", "arg": str(gps_offset_x_ft)},
                    {"name": "offset y flag", "arg": "--gps-offset-y-ft"},
                    {"name": "offset y value", "arg": str(gps_offset_y_ft)},
                    {"name": "image width flag", "arg": "--image-width-px"},
                    {"name": "image width value", "arg": str(image_width_px)},
                    {"name": "image height flag", "arg": "--image-height-px"},
                    {"name": "image height value", "arg": str(image_height_px)},
                ]
            )

        payload = {
            "name": f"harvest-heatmap-{digid}",
            "description": f"Heatmap generation for pipeline {digid}",
            "appId": "harvest-Custom-Shapefile-gupta1543",
            "appVersion": "1.0.0",
            "execSystemId": system_id,
            "execSystemLogicalQueue": "tapisShared" if system_id == "expanse-tapis" else "cpu" if system_id in ["pitzer-tapis", "cardinal-tapis"] else "nextgen",
            "archiveSystemId": archsystem,
            "archiveSystemDir": archlocation,
            "nodeCount": 1,
            "coresPerNode": 12,  
            "memoryMB": 8192,    
            "maxMinutes": 200,   
            "fileInputs": file_inputs,
            "parameterSet": {
                "appArgs": app_args,
                "schedulerOptions": [
                    {"name": "slurm account",
                        "arg": f"-A {get_slurmaccount(digid)}"},
                    {"name": "job name", "arg": "--job-name=enhanced-shapefile-gen"},
                    {"name": "cpu cores", "arg": f"--cpus-per-task=10"},

                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": container_bind,
                    }
                ],
                "envVariables": [
                    {
                        "key": "OMP_NUM_THREADS",
                        "value": "10"
                    },
                    {
                        "key": "MKL_NUM_THREADS",
                        "value": "10"
                    }
                ],
                "archiveFilter": {"includeLaunchFiles": False},
            },
        }
        
        if system_id in osc_systems:
            payload.update({
                "execSystemExecDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemInputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemOutputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}/output",
            })

        print(f"-------------------------------------------chek before -------------------------------")
        print(f"Submitting enhanced job with payload: {payload}")
        resp = None
        for attempt in range(3):
            resp = requests.post(
                TAPIS_SUBMIT,
                headers={"X-Tapis-Token": token, "Content-Type": "application/json"},
                json=payload,
            )
            if resp.status_code == 200:
                break
            err_text = resp.text or ""
            print(f"Tapis error response: {err_text}")
            is_ssh_channel = "TAPIS_SSH_EXEC_CHANNEL_ERROR" in err_text
            if is_ssh_channel and attempt < 2:
                time.sleep(5 * (attempt + 1))
                continue
            resp.raise_for_status()

        result = resp.json()
        job_id = result["result"]["uuid"]
        print(f"Job submitted successfully: {result}")
        start_retry_thread(
            digid,
            token,
            payload,
            {"X-Tapis-Token": token, "Content-Type": "application/json"},
            "Heatmap",
            get_heatmapjob,
            set_heatmapjob,
        )
        set_heatmapjob(digid, job_id)
        return job_id


def get_tapis_system_file(path):
    if not path:
        raise ValueError("Path cannot be None or empty")

    path = path.replace("tapis://", "")

    return path[0: path.index("/")], path[path.index("/") + 1:]

# ----------------- object_detector code------------


class ObjectDetector:
    def __init__(self):
        self.sid = 0

    def __str__(self):
        return "ObjectDetector"

    def run(self, digid, token, hf_token=None):
         
        
        config = get_object_detector_config(digid)
        if not config or not config.get('class_configs'):
            raise ValueError("No object detector configuration found")

        if not config.get('input_path'):
            raise ValueError("No input path configured")

        job_uri = get_jobdir(digid)
        if not job_uri:
            raise ValueError(f"No jobdir configured for pipeline {digid}")

        archsystem, archlocation = get_tapis_system_file(job_uri)

        def to_tapis_uri(system_id, file_path):
            return f"tapis://{system_id}/{file_path}"

        headers = {"X-Tapis-Token": token, "Content-Type": "application/json"}

        # Build class configs for the script
        class_configs = []
        for i, class_config in enumerate(config['class_configs']):
            class_configs.append({
                "class_name": class_config['class_name'],
                "prediction_value": i + 1,
                "search_terms": class_config['search_terms']
            })

        configured_system = config.get('system', 'expanse-tapis')
        input_path = config['input_path']
        input_src = f"{input_path.lstrip('/')}"

        model_name_raw = str(config.get("model_name", "") or "").strip()
        if not model_name_raw:
            raise ValueError("model_name must be configured for object detector")

        od_name_lc = model_name_raw.lower().replace(" ", "")
        needs_hf_od = "sam3" in od_name_lc
        if needs_hf_od:
            if not hf_token or not str(hf_token).strip():
                raise ValueError(
                    "SAM3-class models require HF_TOKEN from the user vault (hftoken); configure the token before submitting."
                )

        app_args = [
            {"name": "input folder flag", "arg": "--input_folder"},
            {"name": "input folder value", "arg": "/input"},
            {"name": "output folder flag", "arg": "--output_folder"},
                    {"name": "output folder value", "arg": "/output/object_detector_output"},
            {"name": "confidence threshold flag", "arg": "--confidence_threshold"},
            {"name": "confidence threshold value",
                "arg": str(config['confidence_threshold'])},
            {"name": "preserve metadata flag", "arg": "--preserve_metadata"},
            {"name": "num workers flag", "arg": "--num_workers"},
            {"name": "num workers value", "arg": "12"},
            {"name": "class configs flag", "arg": "--class_configs"},
            {"name": "class configs value", "arg": base64.b64encode(
                json.dumps(class_configs).encode()).decode()}
        ]

        gpu_count = 1
        try:
            gpu_count = get_gpus(digid)
        except:
            gpu_count = 1

        env_variables = [
            {"key": "OMP_NUM_THREADS", "value": "12"},
            {"key": "MKL_NUM_THREADS", "value": "12"},
        ]
        if needs_hf_od and hf_token:
            env_variables.extend(
                [
                    {"key": "HF_TOKEN", "value": str(hf_token).strip()},
                    {"key": "TRANSFORMERS_CACHE", "value": "/tmp/hf_cache"},
                    {"key": "HF_HOME", "value": "/tmp/hf_cache"},
                ]
            )
        env_variables.append({"key": "MODEL_NAME", "value": model_name_raw})
        
        payload = {
            "name": f"harvest-object-detector-{digid}",
            "description": f"Harvest Object Detector for pipeline {digid}",
            "appId": "harvest-Classifier-gupta.1543",
            "appVersion": "1.0.0",
            "execSystemId": archsystem,
            "execSystemLogicalQueue": "tapisGPUshared" if configured_system == "expanse-tapis" else "gpu" if configured_system in ["cardinal-tapis", "pitzer-tapis"] else "nextgen",
            "archiveSystemId": archsystem,
            "archiveSystemDir": archlocation,
            "nodeCount": 1,
            "coresPerNode": 12,
            "memoryMB": 32768,
            "maxMinutes": 370,
            "fileInputs": [
                {
                    "name": "container SIF",
                    "envKey": "sifpath",
                    "autoMountLocal": True,
                    "sourceUrl": "https://icicleai.tapis.io/v3/files/postits/redeem/2199a92f-9a50-45c8-9a66-8443b2b42034-010",
                    "targetPath": "owlv2_classifier.sif",
                },
                {
                    "name": "input images",
                    "envKey": "INPUT_DIR",
                    "autoMountLocal": True,
                    "sourceUrl": to_tapis_uri(archsystem, input_src),
                    "targetPath": "input",
                }
            ],
            "parameterSet": {
                "appArgs": app_args,
                "schedulerOptions": [
                    {"arg": f"-G {gpu_count}", "name": "gpu_per_node"},
                    {"name": "slurm account",
                        "arg": f"-A {get_slurmaccount(digid)}"},
                    {"name": "job name", "arg": "--job-name=owlv2-object-detector"},

                ],
                "containerArgs": [
                    {

                        "name": "gpu support",

                        "arg": "--nv",

                    },

                    {
                        "name": "binding",
                        "arg": "--bind $PWD/output:/output,$PWD/input:/input",
                    }
                ],
                "envVariables": env_variables,
                "archiveFilter": {"includeLaunchFiles": False},
            }
        }
        
        if configured_system in osc_systems:
            payload.update({
                "execSystemExecDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemInputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemOutputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}/output",
            })
        
        print("-------------------------------- check here -------------------------------")
        print(f"Object Detector payload: {json.dumps(payload, indent=2)}")

        response = None
        for attempt in range(3):
            response = requests.post(url, headers=headers, json=payload)
            if response.status_code == 200:
                break
            err_text = response.text or ""
            print(f"ObjectDetector submit attempt {attempt + 1}/3 failed: {err_text}")
            is_ssh_channel = "TAPIS_SSH_EXEC_CHANNEL_ERROR" in err_text
            if is_ssh_channel and attempt < 2:
                # transient remote-channel timeout; retry with small backoff
                time.sleep(5 * (attempt + 1))
                continue
            break

        if response is not None and response.status_code == 200:
            result = response.json()
            job_id = result["result"]["uuid"]
            update_object_detector_progress(digid, 0, job_id, 0, "", "")
            set_object_detectorjob(digid, job_id)
            return job_id
        raise Exception(f"Job submission failed: {response.text if response is not None else 'no response'}")

# ------------classifier code----------


class Classifier:
    def __init__(self):
        self.sid = 0

    def __str__(self):
        return "Classifier"

    def run(self, digid, token, hf_token=None):
        config = get_classifier_config(digid)
        if not config or not config.get('class_configs'):
            raise ValueError("No classifier configuration found")

        if not config.get('input_json_path'):
            raise ValueError("No input JSON path configured")

        if not config.get('input_images_dir'):
            raise ValueError("No input images directory configured")

        job_uri = get_jobdir(digid)
        if not job_uri:
            raise ValueError(f"No jobdir configured for pipeline {digid}")

        archsystem, archlocation = get_tapis_system_file(job_uri)

        def to_tapis_uri(system_id, file_path):
            return f"tapis://{system_id}/{file_path}"

        headers = {"X-Tapis-Token": token, "Content-Type": "application/json"}

        class_configs = config['class_configs']
        configured_system = config.get('system', 'expanse-tapis')
        input_json_path = config['input_json_path']
        input_images_dir = config['input_images_dir']

        def normalize_path(raw_path: str) -> str:
            if not raw_path:
                return ""
            if raw_path.startswith("tapis://"):
                raw_path = raw_path.replace("tapis://", "", 1)
            return raw_path.lstrip("/")

        input_images_base = normalize_path(input_images_dir)

        job_class_configs = []
        for cfg in class_configs:
            cfg_copy = cfg.copy()
            src_path = cfg_copy.get("source_image_path", "")
            if src_path:
                normalized_src = normalize_path(src_path)
                if input_images_base and normalized_src.startswith(input_images_base):
                    rel_path = normalized_src[len(
                        input_images_base):].lstrip("/")
                    cfg_copy["source_image_path"] = rel_path or os.path.basename(
                        src_path)
                else:
                    cfg_copy["source_image_path"] = os.path.basename(src_path)
            job_class_configs.append(cfg_copy)

        if input_images_dir.startswith("tapis://"):
            input_images_src = input_images_dir.replace(
                "tapis://", "").lstrip('/')
        else:
            input_images_src = f"{input_images_dir.lstrip('/')}"

        if input_json_path.startswith("tapis://"):
            input_json_src = input_json_path.replace(
                "tapis://", "").lstrip('/')
        else:
            input_json_src = f"{input_json_path.lstrip('/')}"

        if input_json_path.endswith(".json"):
            json_path_clean = input_json_src
            json_dir_path = "/".join(json_path_clean.split("/")
                                     [:-1]) if "/" in json_path_clean else ""
            json_filename = json_path_clean.split("/")[-1]
            json_mount_path = f"/input_json/{json_filename}"
            json_mount_source = json_dir_path if json_dir_path else input_json_src
        else:
            json_dir_path = input_json_src
            json_filename = "overall_results.json"
            json_mount_path = f"/input_json/{json_filename}"
            json_mount_source = input_json_src
        
        model_name_raw = str(config.get("model_name", "") or "").strip()
        if not model_name_raw:
            raise ValueError("model_name must be configured for classifier")

        cl_name_lc = model_name_raw.lower()
        needs_hf_cl = "dinov3" in cl_name_lc or "dino" in cl_name_lc
        if needs_hf_cl and (not hf_token or not str(hf_token).strip()):
            raise ValueError(
                "This classifier needs HF_TOKEN from the user vault (hftoken); configure the token before submitting.",
            )

        app_args = [
            {"name": "input json flag", "arg": "--input_json"},
            {"name": "input json value", "arg": json_mount_path},
            {"name": "input images dir flag", "arg": "--input_images_dir"},
            {"name": "input images dir value", "arg": "/input_images"},
            {"name": "output json flag", "arg": "--output_json"},
            {"name": "output json value", "arg": "/output/classifier_result.json"},
            {"name": "output images dir flag", "arg": "--output_images_dir"},
            {"name": "output images dir value", "arg": "/output/classifier_output"},
            {"name": "class configs flag", "arg": "--class_configs"},
            {"name": "class configs value", "arg": base64.b64encode(
                json.dumps(job_class_configs).encode()).decode()}
        ]

        gpu_count = 1
        try:
            gpu_count = get_gpus(digid)
        except:
            gpu_count = 1
        
        env_variables = [
            {
                "key": "OMP_NUM_THREADS",
                "value": "12"
            },
            {
                "key": "MKL_NUM_THREADS", 
                "value": "12"
            },
            {
                "key": "MODEL_NAME",
                "value": model_name_raw
            },
        ]
        if needs_hf_cl and hf_token and str(hf_token).strip():
            env_variables.extend(
                [
                    {
                        "key": "HF_TOKEN",
                        "value": str(hf_token).strip()
                    },
                    {
                        "key": "TRANSFORMERS_CACHE",
                        "value": "/tmp/hf_cache"
                    },
                    {
                        "key": "HF_HOME",
                        "value": "/tmp/hf_cache"
                    }
                ]
            )

        payload = {
            "name": f"harvest-classifier-{digid}",
            "description": f"Harvest Classifier for pipeline {digid}",
            "appId": "harvest-Dino-Classifier-Parth-gupta.1543",
            "appVersion": "1.0.0",
            "execSystemId": archsystem,
            "execSystemLogicalQueue": "tapisGPUshared" if configured_system == "expanse-tapis" else "gpu" if configured_system in ["cardinal-tapis", "pitzer-tapis"] else "nextgen",
            "archiveSystemId": archsystem,
            "archiveSystemDir": archlocation,
            "nodeCount": 1,
            "coresPerNode": 12,
            "memoryMB": 32768,
            "maxMinutes": 370,
            "fileInputs": [
                {
                    "name": "container SIF",
                    "envKey": "sifpath",
                    "autoMountLocal": True,
                    "sourceUrl": "https://icicleai.tapis.io/v3/files/postits/redeem/696b4df4-5236-4e61-b9a4-82916f7443f9-010",
                    "targetPath": "dinov3_classifier.sif",
                },
                {
                    "name": "input json",
                    "envKey": "INPUT_JSON",
                    "autoMountLocal": True,
                    "sourceUrl": to_tapis_uri(archsystem, json_mount_source),
                    "targetPath": "input_json",
                },
                {
                    "name": "input images",
                    "envKey": "INPUT_IMAGES",
                    "autoMountLocal": True,
                    "sourceUrl": to_tapis_uri(archsystem, input_images_src),
                    "targetPath": "input_images",
                }
            ],
            "parameterSet": {
                "appArgs": app_args,
                "schedulerOptions": [
                    {"arg": f"-G {gpu_count}", "name": "gpu_per_node"},
                    {"name": "slurm account",
                        "arg": f"-A {get_slurmaccount(digid)}"},
                    {"name": "job name", "arg": "--job-name=dinov3-classifier"},
                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": "--bind $PWD/output:/output,$PWD/input_json:/input_json,$PWD/input_images:/input_images",
                    }
                ],
                "envVariables": env_variables,
                "archiveFilter": {"includeLaunchFiles": False},
            }
        }
        if configured_system in osc_systems:
            payload.update({
                "execSystemExecDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemInputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemOutputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}/output",
            })
        
        print("-------------------------------- check here -------------------------------")
        print(f"Classifier payload: {json.dumps(payload, indent=2)}")
        response = None
        for attempt in range(3):
            response = requests.post(url, headers=headers, json=payload)
            if response.status_code == 200:
                break
            err_text = response.text or ""
            print(f"Classifier submit attempt {attempt + 1}/3 failed: {err_text}")
            is_ssh_channel = "TAPIS_SSH_EXEC_CHANNEL_ERROR" in err_text
            if is_ssh_channel and attempt < 2:
                time.sleep(5 * (attempt + 1))
                continue
            break

        if response is not None and response.status_code == 200:
            result = response.json()
            job_id = result["result"]["uuid"]
            update_classifier_progress(digid, 0, job_id, 0, "", "")
            set_classifierjob(digid, job_id)
            return job_id
        else:
            raise Exception(f"Job submission failed: {response.text if response is not None else 'no response'}")
# -----------end classifier code----------


class ObjectDetectionClassSupports:

    def __str__(self):
        return "ObjectDetectionClassSupports"

    def run(digid, token, body, secret):
        print("run generate class supports")
        
        headers = {"X-Tapis-Token": token, "content-type": "application/json"}
        annotationsFileName = body["annotationFilePath"][body["annotationFilePath"].rfind(
            '/')+1:]
        print(f"annotations file name is {annotationsFileName}")
        annDir = body["annotationFilePath"][:body["annotationFilePath"].rfind(
            "/")]
        print(f"annotations file path is {annDir}")
        system = body["system"]
        print(f"crop-size is {body['cropSize']}")
        queue = "tapisGPUshared" if system == "expanse-tapis" else "gpu" if system in ["cardinal-tapis", "pitzer-tapis"] else "nextgen"
        embedder_list = body["models"]
        emb_str = ""
        for embedder in embedder_list:
            if "dinov3" in embedder.lower():
                emb_str += "dinov3 "
            if "owlv2" in embedder.lower():
                emb_str += "owlv2 "
            if "bioclip" in embedder.lower():
                emb_str += "bioclip "

        emb_str = emb_str.rstrip(" ")
        print(f"embedding backend is {emb_str}")

        data = {
            "name": f"{body['name']}",
            "appId": "generate_class_supports_od",
            "appVersion": "1.0.0",
            "description": "Test job for generate class supports object-detection",
            "nodeCount": 1,
            "coresPerNode": 8,
            "memoryMB": 64800,
            "maxMinutes": 210,
            "execSystemId": f"{system}",
            "execSystemLogicalQueue": f"{queue}",
            "archiveSystemId": f"{system}",
            "archiveSystemDir": f"{body['outputDir']}",
            "fileInputs": [
            {
                "name": "container SIF",
                "envKey": "sifpath",
                "autoMountLocal": True,
                "sourceUrl": SMART_LABELER_CLASS_SUPPORT_IMAGE,
                "targetPath": "class_supports.sif"
            },
            {
                "name": "source",
                "envKey": "SRC_DIR",
                "autoMountLocal": True,
                "sourceUrl": f"tapis://{system}{body['srcImgDir']}",
                "targetPath": "workdir"
            },
            {
                "name": "ann",
                "envKey": "ANN_DIR",
                "autoMountLocal": True,
                "sourceUrl": f"tapis://{system}{annDir}",
                "targetPath": "ann"
            }
            ],
            "parameterSet": {
                "appArgs": [
                    {"name": "Source image path", "arg": "--src_path"},
                    {"name": "source path value", "arg": "/workdir"},
                    {"name": "annotations file path", "arg": "--ann_path"},
                    {"name": "ann path value", "arg": f"/ann/{annotationsFileName}"},
                    {"name": "method", "arg": "--method"},
                    {"name": "method value", "arg": "image"},
                    {"name": "output path", "arg": "--output_path"},
                    {"name": "output path value", "arg": "/output"},
                    {"name": "crop size", "arg": "--crop_size"},
                    {"name": "crop size value",
                        "arg": f"{body['crop_sizes'] if body['crop_sizes'] else ''}".replace(' ', '')},
                    {"name": "embedder", "arg": "--embedding_backend"},
                    {"name": "emb value", "arg": f"{emb_str}"}
                ],
                "schedulerOptions": [
                    {"arg": "-G 1", "name": "gpu_per_node"},
                    {"name": "slurm account",
                        "arg": f"-A {get_slurmaccount(digid)}"},
                    {"name": "job name", "arg": "--job-name=object-detector"}
                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": "--bind $PWD/output:/output,$PWD/workdir:/workdir,$PWD/ann:/ann"
                    }
                ],
                "archiveFilter": {
                    "includeLaunchFiles": False
                }
            }
        }
        if system in osc_systems:
            data.update({
                "execSystemExecDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemInputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemOutputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}/output",
            })
        if secret:
            data["parameterSet"]["envVariables"] = [
                {
                    "key": "HF_TOKEN",
                    "value": secret
                }
            ]
        # send request
        print(f"body: {data}")
        try:
            res = requests.post(url, data=json.dumps(data), headers=headers)
            res.raise_for_status()
            print(str(res))
            print(str(res.text))
            # get jobid
            if res.status_code == 200:
                sid = res.json()["result"]["uuid"]
                print(sid)
                update_object_detection(
                    digid, {"generate_class_supports_job_id": sid})
            else:
                print(f"Failed to submit job, status code: {res.status_code}")
                return None
            return sid
        except requests.exceptions.RequestException as e:
            print(f"Error submitting object detection job: {e}")
            return None
        except Exception as e:
            print(f"Unexpected error: {e}")
            return None


class ObjectDetection:

    def __str__(self):
        return "ObjectDetectionObjectnessThreshold"

    def run(digid, token, body, secret):
        print("run optimize objectness threshold")
        
        headers = {"X-Tapis-Token": token, "content-type": "application/json"}
        print(f"is query dir is {body['is_query_dir']}")
        if body['is_query_dir']:
            queryFilePath = body["queryImagePath"]
            queryFileName = ""
        else:
            queryFilePath = body["queryImagePath"][:body["queryImagePath"].rfind(
                '/')]
            queryFileName = body["queryImagePath"][body["queryImagePath"].rfind(
                '/')+1:]
        print(f"query file name is {queryFileName}")
        print(f"query file path is {queryFilePath}")
        system = body["system"]
        queue = "tapisGPUshared" if system == "expanse-tapis" else "gpu" if system in ["cardinal-tapis", "pitzer-tapis"] else "nextgen"

        # Parse comma-separated proposer model names and identify types
        proposer_ids = body["proposer_ids"].strip()
        proposer_models = [m.strip().lower()
                           for m in proposer_ids.split(",") if m.strip()]
        proposer = ""
        for model_name in proposer_models:
            if "sam" in model_name:
                proposer += "sam3 "
            elif "owlv2" in model_name:
                proposer += "owlv2 "

        print(f"proposer is {proposer}")
        print(f"proposer models: {proposer_models}")

        # Parse comma-separated embedder model names and identify types
        embedder_ids = body["embedder_ids"].strip()
        embedder_models = [m.strip().lower()
                           for m in embedder_ids.split(",") if m.strip()]
        embedder = ""
        for model_name in embedder_models:
            if "dinov3" in model_name:
                embedder += "dinov3 "
            elif "owlv2" in model_name:
                embedder += "owlv2 "
            elif "bioclip" in model_name:
                embedder += "bioclip "

        embedder = embedder.rstrip(" ")
        proposer = proposer.rstrip(" ")
        print(f"embedder is {embedder}")
        print(f"embedder models: {embedder_models}")

        data = {
            "name": f"{body['name']}",
            "appId": "objectness_threshold_od",
            "appVersion": "1.0.0",
            "description": "Test job for optimize objectness threshold",
            "nodeCount": 1,
            "coresPerNode": 8,
            "memoryMB": 64800,
            "maxMinutes": 210,
            "execSystemId": f"{system}",
            "execSystemLogicalQueue": f"{queue}",
            "archiveSystemId": f"{system}",
            "archiveSystemDir": f"{body['outputDir']}",
            "fileInputs": [
            {
                "name": "container SIF",
                "envKey": "sifpath",
                "autoMountLocal": True,
                "sourceUrl": SMART_LABELER_PROPOSAL_GENERATION_IMAGE,
                "targetPath": "objectness_t.sif"
            },
            {
                "name": "query",
                "envKey": "QUERY_DIR",
                "autoMountLocal": True,
                "sourceUrl": f"tapis://{system}{queryFilePath}",
                "targetPath": "query"
            }
            ],
            "parameterSet": {
                "appArgs": [
                    {"name": "query image path", "arg": "--image_dir"},
                    {"name": "query path value",
                     "arg": f"/query/{queryFileName}" if queryFileName else "/query"},
                    {"name": "output path", "arg": "--output_dir"},
                    {"name": "output path value", "arg": "/output"},
                    {"name": "objectness threshold", "arg": "--confidence"},
                    {"name": "objectness threshold value",
                     "arg": f"{body['objectnessThreshold']}"},
                    {"name": "nms iou", "arg": "--nms_iou"},
                    {"name": "nms iou value",
                        "arg": f"{body['nmsIoUThreshold']}"},
                    {"name": "batch size", "arg": "--batch_size"},
                    {"name": "batch size value",
                        "arg": f"{body['batch_size']}"},
                    {"name": "tile size", "arg": "--tile_size"},
                    {"name": "tile size value", "arg": f"{body['tile_size']}"},
                    {"name": "overlap ratio", "arg": "--overlap_ratio"},
                    {"name": "overlap ratio value",
                     "arg": f"{body['overlap_ratio']}"},
                    {"name": "embedding backend", "arg": "--embedder"},
                    {"name": "embedding backend value", "arg": f"{embedder}"},
                    {"name": "proposer", "arg": "--proposer"},
                    {"name": "proposer value", "arg": f"{proposer}"}
                ],
                "schedulerOptions": [
                    {"arg": "-G 1", "name": "gpu_per_node"},
                    {"name": "slurm account",
                     "arg": f"-A {get_slurmaccount(digid)}"},
                    {"name": "job name", "arg": "--job-name=object-detector"}
                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": "--bind $PWD/output:/output,$PWD/query:/query"
                    }
                ],
                "archiveFilter": {
                    "includeLaunchFiles": False
                }
            }
        }
        # if body.get('is_query_dir', False):
        #     data['parameterSet']['appArgs'].extend([
        #         {"name": "is_dir", "arg": "--is_query_dir"},
        #     ])
        if body.get('is_sahi', False):
            data['parameterSet']['appArgs'].extend([
                {"name": "is_sahi", "arg": "--is_sahi"},
            ])
        if system in osc_systems:
            data.update({
                "execSystemExecDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemInputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemOutputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}/output",
            })
        if secret:
            data["parameterSet"]["envVariables"] = [
                {
                    "key": "HF_TOKEN",
                    "value": secret
                }
            ]
        # send request
        print(f"body: {data}")
        try:
            res = requests.post(url, data=json.dumps(data), headers=headers)
            res.raise_for_status()
            print(str(res))
            print(str(res.text))
            # get jobid
            if res.status_code == 200:
                sid = res.json()["result"]["uuid"]
                print(sid)
                update_query_image_configuration(
                    body["id"], {'objectnessThresholdJobId': sid})
                update_current_configuration(body["id"], digid)
            else:
                print(f"Failed to submit job, status code: {res.status_code}")
                return None
            return sid
        except requests.exceptions.RequestException as e:
            print(f"Error submitting object detection job: {e}")
            return None
        except Exception as e:
            print(f"Unexpected error: {e}")
            return None


class ObjectClassification:

    def __str__(self):
        return "ObjectClassification"

    def run(digid, token, body, secret):
        print("run generate objectness threshold")
        
        headers = {"X-Tapis-Token": token, "content-type": "application/json"}
        print(f"is query dir is {body['is_query_dir']}")
        if body['is_query_dir']:
            queryFilePath = body["queryImagePath"]
            queryFileName = ""
        else:
            queryFilePath = body["queryImagePath"][:body["queryImagePath"].rfind(
                '/')]
            queryFileName = body["queryImagePath"][body["queryImagePath"].rfind(
                '/')+1:]

        print(f"query file name is {queryFileName}")
        print(f"query file path is {queryFilePath}")
        system = body["system"]
        # class_supports_path = body["class_support_paths"][:body["class_support_paths"].rfind('/')]
        # class_supports_file = body["class_support_paths"][body["class_support_paths"].rfind('/')+1:]
        # print(f"class supports file is {class_supports_file}")
        # object_features_path = body["object_feature_tensor_file_path"][:body["object_feature_tensor_file_path"].rfind('/')]
        # object_features_file = body["object_feature_tensor_file_path"][body["object_feature_tensor_file_path"].rfind('/')+1:]
        # print(f"class supports path is {class_supports_path}")
        # print(f"object features path is {object_features_path}")
        queue = "tapisShared" if system == "expanse-tapis" else "cpu" if system in [
            "pitzer-tapis", "cardinal-tapis"] else "nextgen"

        data = {
            "name": f'{body["name"]}',
            "appId": "object_classification_smart_labeller",
            "appVersion": "1.0.0",
            "description": f"Job to predict class",
            "nodeCount": 1,
            "coresPerNode": 8,
            "memoryMB": 64800,
            "maxMinutes": 210,
            "execSystemId": f"{system}",
            "execSystemLogicalQueue": f"{queue}",
            "archiveSystemId": f"{system}",
            "archiveSystemDir": f"{body['outputDir']}",
            "fileInputs": [
                {
                    "name": "container SIF",
                    "envKey": "sifpath",
                    "autoMountLocal": True,
                    "sourceUrl": SMART_LABELER_CLASSIFICATION_IMAGE,
                    "targetPath": "object_classification.sif"
                },
                {
                    "name": "query",
                    "envKey": "QUERY_DIR",
                    "autoMountLocal": True,
                    "sourceUrl": f"tapis://{system}{queryFilePath}",
                    "targetPath": "query"
                }
            ],
            "parameterSet": {
                "appArgs": [
                    {
                        "name": "query image path",
                        "arg": "--qry_path"
                    },
                    {
                        "name": "query path value",
                        "arg": f"/query/{queryFileName}" if queryFileName else "/query"
                    },
                    {
                        "name": "output path",
                        "arg": "--output_path"
                    },
                    {
                        "name": "output path value",
                        "arg": "/output"
                    },
                    {
                        "name": "class supports file path",
                        "arg": "--class_support_file_paths"
                    },
                    {
                        "name": "class support path value",
                        "arg": f"{body['class_support_paths']}"
                    },
                    {
                        "name": "object features path",
                        "arg": "--object_features_file_paths"
                    },
                    {
                        "name": "object features path value",
                        "arg": f"{body['proposal_tensor_paths']}"
                    },
                    {
                        "name": "model name",
                        "arg": "--embedding_backends"
                    },
                    {
                        "name": "model name value",
                        "arg": f"{body['models']}"
                    },
                    {
                        "name": "objectness threshold",
                        "arg": "--objectness_threshold"
                    },
                    {
                        "name": "objectness threshold value",
                        "arg": f"{body['objectnessThreshold']}"
                    },
                    {
                        "name": "similarity t",
                        "arg": "--similarity_threshold"
                    },
                    {
                        "name": "similarity t value",
                        "arg": f"{body['similarityThreshold']}"
                    }
                ],
                "schedulerOptions": [
                    {
                        "name": "slurm account",
                        "arg": f"-A {get_slurmaccount(digid)}"
                    },
                    {
                        "name": "job name",
                        "arg": "--job-name=object-detector"
                    }
                ],
                "containerArgs": [
                    {
                        "name": "binding",
                        "arg": "--bind $PWD/output:/output,$PWD/query:/query"
                    }
                ],
                "archiveFilter": {
                    "includeLaunchFiles": False
                }
            }
        }
        if body.get('is_query_dir', False):
            data['parameterSet']['appArgs'].extend([
                {"name": "is_dir", "arg": "--is_query_dir"},
            ])
        if system in osc_systems:
            data.update({
                "execSystemExecDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemInputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}",
                "execSystemOutputDir": "/fs/ess/PAS2699/new_jobs/${JobUUID}/output",
            })
        if secret:
            data["parameterSet"]["envVariables"] = [
                {
                    "key": "HF_TOKEN",
                    "value": secret
                }
            ]
        # send request
        print(f"body: {data}")
        try:
            res = requests.post(url, data=json.dumps(data), headers=headers)
            res.raise_for_status()
            print(str(res))
            print(str(res.text))
            # get jobid
            if res.status_code == 200:
                sid = res.json()["result"]["uuid"]
                print(sid)
                update_query_image_configuration(
                    body['id'], {'detectionJobId': sid})
            else:
                print(f"Failed to submit job, status code: {res.status_code}")
                return None
            return sid
        except requests.exceptions.RequestException as e:
            print(f"Error submitting object detection job: {e}")
            return None
        except Exception as e:
            print(f"Unexpected error: {e}")
            return None
