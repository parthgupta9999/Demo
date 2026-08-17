import string
import sys
import re
import os
import io
import json
import pickle
import argparse
import datetime
import time
import tempfile
import subprocess
import glob
import pathlib
import types
import traceback
import urllib.parse
import urllib.request
import base64
import zipfile
import math

import numpy as np
import cv2
import pandas as pd
import fiona
import geopandas as gpd
import pydeck as pdk
from PIL import Image

from flask import Flask, render_template, send_file, send_from_directory, abort
from flask import request, redirect, url_for
from flask import jsonify, make_response, Response
from werkzeug.utils import secure_filename
from werkzeug.wsgi import wrap_file
from flask_cors import CORS

from job_scripts.job_scheduler import JobScheduler
from job_scripts.script_writer import *
from job_scripts.sbatch import *

from db import *
from steps import *
from pipelines import *
from DatasetManager import DatasetManager
from InfWorker import *
from TapisUtil import TapisDownload, TapisUpload


os.environ["APP_CONFIG_PATH"] = "./config.yaml"
os.environ["FRONT_URL"] = "https://localhost:5173"
os.environ["COOKIE_DOMAIN"] = "localhost:11111"

from iciflaskn import icicle_flaskn, auth
from iciflaskn.config import config

app = Flask(__name__, template_folder="templates")

CORS(app, resources={r"/*": {"origins": "*"}})

# CORS(app)
app.config["TEMPLATES_AUTO_RELOAD"] = True
app.config.from_object(__name__)
temploc = "/tmp/"
userhome = os.getenv("HOME") + "/harvest/"
if not os.path.exists(userhome):
    os.mkdir(userhome)
    # print(subprocess.run(f"nfs4_setfacl -a A:df:harvesttest@osc.edu:RWX "+os.getenv("HOME")[0:os.getenv("HOME").rfind("/",1)] ,shell=True))
    subprocess.run(
        f"nfs4_setfacl -a A:df:harvesttest@osc.edu:RWX " + os.getenv("HOME"), shell=True
    )
    subprocess.run(
        f"nfs4_setfacl -a A:df:harvesttest@osc.edu:RWX " + userhome, shell=True
    )
if not os.path.exists(userhome + "jsons"):
    os.mkdir(userhome + "jsons")
if not os.path.exists(userhome + "models"):
    os.mkdir(userhome + "models")
    subprocess.run(
        f"nfs4_setfacl -a A:df:harvesttest@osc.edu:RWX " + userhome + "models",
        shell=True,
    )
prefix = os.getenv("PASSENGER_BASE_URI")


# app.register_blueprint(icicle_flaskn)


PATRA_BASE = "https://patraserver.pods.icicleai.tapis.io"
PATRA_BASE_NEW = "https://patrabackend.pods.icicleai.tapis.io"


@app.route("/tapisui-entry", methods=["GET"])
def tapisUI_entry():
    """
    Entrypoint for TapisUI iframe
    """
    jwt = request.args.get("jwt")

    if not jwt:
        raise Exception(f"Error: No JWT in request")

    # Verify JWT was created using Tapis OAuth and get username
    username = auth.get_username(jwt)

    response = make_response(redirect(os.environ["FRONT_URL"], code=302))

    domain = os.environ["COOKIE_DOMAIN"]
    response.set_cookie("token", jwt, domain=domain, secure=False)
    response.set_cookie("username", username, domain=domain, secure=False)

    return response


@app.route("/login", methods=["GET"])
def login():
    """
    Check for the existence of a login session, and if none exists, start the OAuth2 flow.
    """
    authenticated, _, _ = auth.is_logged_in()
    # if already authenticated, redirect to the root URL
    if authenticated:
        result = {"path": "/", "code": 302}
        return result
    # otherwise, start the OAuth flow
    callback_url = f"{config['app_base_url']}/oauth2/callback"
    tapis_url = f"{config['tapis_base_url']}/v3/oauth2/authorize?client_id={config['client_id']}&redirect_uri={callback_url}&response_type=code"
    # print('no, not auth, redirect to:',tapis_url)
    result = {"path": tapis_url, "code": 302}
    return jsonify(result)


@app.route("/oauth2/callback", methods=["GET"])
def callback():
    """
    Process a callback from a Tapis authorization server:
      1) Get the authorization code from the query parameters.
      2) Exchange the code for a token
      3) Add the user and token to the sessionhttps
      4) Redirect to the /data endpoint.
    """
    code = request.args.get("code")
    if not code:
        raise Exception(f"Error: No code in request; debug: {request.args}")
    url = f"{config['tapis_base_url']}/v3/oauth2/tokens"
    data = {
        "code": code,
        "redirect_uri": f"{config['app_base_url']}/oauth2/callback",
        "grant_type": "authorization_code",
    }
    try:
        response = requests.post(
            url, data=data, auth=(config["client_id"], config["client_key"])
        )
        response.raise_for_status()
        json_resp = json.loads(response.text)
        token = json_resp["result"]["access_token"]["access_token"]
    except Exception as e:
        raise Exception(f"Error generating Tapis token; debug: {e}")

    username = auth.get_username(token)

    response = make_response(redirect(os.environ["FRONT_URL"], code=302))

    domain = os.environ["COOKIE_DOMAIN"]
    response.set_cookie("token", token, domain=domain, secure=False)
    response.set_cookie("username", username, domain=domain, secure=False)

    return response


@app.route("/model_upload/<digid>")
def model_upload(digid):
    GIT_TOKEN = os.environ.get("GITHUB_MODEL_UPLOAD_TOKEN", "")
    jobdir = get_jobdir(digid)
    model_path = jobdir + "/saved_model.pth"
    if not os.path.isdir(f"{userhome}sCI4DDA-Models"):
        print(
            subprocess.run(
                f"cd {userhome}; git clone https://MatthewLieber:{GIT_TOKEN}@github.com/ICICLE-ai/sCI4DDA-Models.git; cd {userhome}sCI4DDA-Models; git lfs install; git lfs track '*.pth';",
                shell=True,
            )
        )
    print(
        subprocess.run(
            f"cp {model_path} {userhome}sCI4DDA-Models/{digid}.pth; cd {userhome}sCI4DDA-Models;git add {digid}.pth; git commit -m 'add new model'; git push ",
            shell=True,
        )
    )
    return "complete"


@app.route("/squeue/<digid>", methods=["GET"])
def squeue(digid):
    token, user = getAuth(request)
    test_pipe(digid, user)
    jobid = 0
    if get_currentstep(digid) < 3:
        jobid = get_preprocessjob(digid)
        return "squeue done job is " + str(jobid)
    else:
        jobid = get_trainingjob(digid)

    print(jobid)
    completed_proc = subprocess.run(
        ["squeue", "-M", "ascend", "-j", str(jobid), "--start"],
        capture_output=True,
    )
    completed_proc2 = subprocess.run(
        ["squeue", "-M", "ascend", "-j", str(jobid)], capture_output=True
    )
    info = completed_proc.stdout.decode("utf-8")
    info2 = completed_proc2.stdout.decode("utf-8")
    if jobid not in info and jobid not in info2:
        set_step(digid, get_currentstep(digid) + 1)
        return "Job is complete please go to next step"
    elif jobid in info:
        return info
    else:
        return info2


@app.route("/download_model/<digid>")
def download_model(digid):
    token, user = getAuth(request)
    test_pipe(digid, user)
    labels_list = get_labels(digid)
    return send_from_directory(
        get_jobdir(digid) + "models", str(digid) + ".pth", cache_timeout=0
    )


@app.route("/send_file/<digid>/<pic>/<token>")
def send_files(digid, pic, token):
    user = auth.get_username(token)
    test_pipe(digid, user)
    data_dir = get_data_dir(digid)
    data_dir = data_dir.replace("tapis://", "")
    print(data_dir)
    pic = pic.replace("%252F", "/")
    headers = {"X-Tapis-Token": token}
    url = f"https://icicleai.tapis.io/v3/files/content/{data_dir}/{pic}"
    print(url)
    response = requests.get(url, headers=headers)
    con = response.content
    # im = Image.open(data_dir + "/" + pic)
    im = Image.open(io.BytesIO(con))
    im = im.convert("RGB")
    buffered = io.BytesIO()
    im.save(buffered, format="JPEG")
    buffered.seek(0)
    return send_file(
        buffered,
        mimetype="image/jpeg",
        as_attachment=True,
        download_name="%s.jpg" % pic,
    )


@app.route("/get_img/<digid>/<system>", methods=["GET"])
def get_img(digid, system):
    imgURL = request.args.get("imgURL").replace("tapis://", "")
    token, user = getAuth(request)
    test_pipe(digid, user)
    headers = {"X-Tapis-Token": token}
    url = f"https://icicleai.tapis.io/v3/files/content/{system}/{imgURL}"
    print(url)
    response = requests.get(url, headers=headers)
    con = response.content
    mimetype = response.headers.get("Content-Type", "application/octet-stream")
    filename = os.path.basename(imgURL)
    is_tif_mimetype = mimetype.lower() == "image/tiff"
    is_tif_extension = filename.lower().endswith((".tif", ".tiff"))
    if is_tif_mimetype or is_tif_extension:
        print(
            f"Detected TIFF image ({filename}, MIME: {mimetype}). Attempting conversion to JPEG."
        )
        try:
            nparr = np.frombuffer(con, np.uint8)
            img_np = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            if img_np is None:
                raise ValueError(
                    "OpenCV could not decode the TIFF image. It might be corrupted or an unsupported TIFF variant."
                )
            success, encoded_image = cv2.imencode(
                ".jpeg", img_np, [int(cv2.IMWRITE_JPEG_QUALITY), 90]
            )

            if not success:
                raise ValueError("OpenCV failed to encode the image to JPEG format.")

            converted_io = io.BytesIO(encoded_image.tobytes())
            new_mimetype = "image/jpeg"
            new_filename = os.path.splitext(filename)[0] + ".jpg"

            print(
                f"Successfully converted and sending {new_filename} as {new_mimetype}"
            )
            return send_file(
                converted_io, mimetype=new_mimetype, download_name=new_filename
            )
        except Exception as e:
            print(f"ERROR: During TIFF conversion for {filename}: {e}")
            abort(500, description=f"Failed to convert TIFF image: {e}")
    else:
        print(f"Sending image ({filename}) as original mimetype: {mimetype}")
        return send_file(io.BytesIO(con), mimetype=mimetype, download_name=filename)   

# @app.route("/save_file/<systemId>/<path>", methods=["POST"])
# def save_file(digid, systemId, path):
#     token, user = getAuth(request)
#     # test_pipe(digid, user)
#     if "file" not in request.files:
#         abort(400, description="No file part in the request")
#     file = request.files["file"]
#     data = file.read()
#     headers = {"X-Tapis-Token": token}
#     url = f"https://icicleai.tapis.io/v3/files/ops/{systemId}/{path}"
#     print(url)
#     response = requests.put(url, headers=headers, data=data)
#     print(response)
#     return "done"

def fetch_file_from_tapis(system, file_path, token):
   
    clean_path = file_path.replace("tapis://", "").lstrip("/")
    headers = {"X-Tapis-Token": token}
    url = f"https://icicleai.tapis.io/v3/files/content/{system}/{clean_path}"
    
    print(f"Fetching file from {url}")
    response = requests.get(url, headers=headers)
    
    if response.status_code != 200:
        raise Exception(f"Tapis file fetch failed: {response.text}")
    
    content = response.content
    mimetype = response.headers.get("Content-Type", "application/octet-stream")
    filename = os.path.basename(clean_path)
    
    return content, mimetype, filename


@app.route("/get_file/<digid>/<system>", methods=["GET"])
def get_file(digid, system):
    raw_path = request.args.get("filePath") or request.args.get("imgURL")
    if not raw_path:
        abort(400, description="Missing filePath or imgURL query parameter")

    token, _ = getAuth(request)
    
    try:
        content, mimetype, filename = fetch_file_from_tapis(system, raw_path, token)
        return send_file(
            io.BytesIO(content),
            mimetype=mimetype,
            as_attachment=False,
            download_name=filename,
        )
    except Exception as e:
        abort(500, description=str(e))
    
@app.route("/get_files/<digid>/<system>", methods=["GET"])
def get_files(digid, system):
    dirPath = request.args.get("dir").replace("tapis://", "")
    token, user = getAuth(request)
    headers = {"X-Tapis-Token": token}
    url = f"https://icicleai.tapis.io/v3/files/ops/{system}/{urllib.parse.quote(dirPath, safe='/-_')}"
    response = requests.get(url, headers=headers)
    if response.status_code != 200:
        return f"Error fetching files: {response.text}", response.status_code
    list_of_files = response.json().get("result", [])
    for file in response.json()["result"]:
        if file["type"] == "file":
            list_of_files.append(file["path"])
    res = {"files": list_of_files}
    return json.dumps(res)
    
@app.route("/pipelines")
def getpipes():
    token, user = getAuth(request)
    pipelines = get_pipelines(user)
    pipelines.sort()
    data = []
    print(len(pipelines))
    steps = new_get_steps(','.join([str(pipe[0]) for pipe in pipelines]),multi=True)    
    print(len(steps))
    try:
        for x, pipe in enumerate(pipelines):
            print(pipe)
            item = {
                "pid": pipe[0],
                "field": "Western",
                "name": pipe[9] if len(pipe) > 9 else None,
                "type": pipe[10] if len(pipe) > 10 else None,
                "task": "Growth Stage",
                "steps": steps[x] if steps and x < len(steps) else [],
            }
            data.append(item)
    except Exception as e:
        print(e)        
    print("data:", data)
    return json.dumps(data)


@app.route("/newpipe/<ids>", methods=["GET", "POST"])
def newpipe(ids):
    token, user = getAuth(request)
    objectDetection = bool(request.args.get("objectDetection", "false").lower() == "true")
    data = json.loads(request.data)
    return create_pipeline(user, data, objectDetection=objectDetection)

@app.route("/workflows/<int:wid>/publish-request", methods=["POST"])
def create_workflow_publish_request(wid):
    token, user = getAuth(request)
    uid = username_to_uid(user)
    result = create_publish_request(wid, uid)
    if not result:
        return json.dumps({"error": "Workflow not found"}), 404
    return json.dumps(result)


@app.route("/workflows/publish-requests/pending", methods=["GET"])
def get_pending_workflow_publish_requests():
    token, user = getAuth(request)
    pending = get_pending_publish_requests()
    return json.dumps(pending)


@app.route("/workflows/publish-requests/<int:request_id>/resolve", methods=["POST"])
def resolve_workflow_publish_request(request_id):
    token, user = getAuth(request)
    data = json.loads(request.data)
    decision = data.get("decision")
    if decision not in ("approved", "denied"):
        return json.dumps({"error": "decision must be approved or denied"}), 400
    result = resolve_publish_request(request_id, decision)
    if not result:
        return json.dumps({"error": "Request not found"}), 404
    return json.dumps(result)



# -----------workflow API endpoints start----------
def verify_workflow_owner(wid, user, require_write=False):
    """Check that the authenticated user owns the workflow, or that it is shared.
    
    Args:
        wid: Workflow ID
        user: Username
        require_write: If True, require ownership (shared workflows are read-only)
    """
    uid = username_to_uid(user)
    w = get_workflow(wid)
    if not w:
        abort(404, "Workflow not found")
    
    # Shared workflows are read-only - require ownership for write operations
    if w["owner"] != uid:
        if require_write or not w.get("is_shared"):
            abort(403, "You do not have access to this workflow")
    
    return w


@app.route("/workflows", methods=["GET"])
def get_workflows():
    """Get all workflows for the authenticated user."""
    token, user = getAuth(request)
    print(f"DEBUG: GET /workflows - user: {user}")
    # ensure_sample_workflow is now called during user creation in username_to_uid
    workflows = get_user_workflows(user)
    print(f"DEBUG: Found {len(workflows)} workflows for user {user}")
    # Attach steps to each workflow
    for w in workflows:
        w["steps"] = get_workflow_steps(w["id"])
    print(f"DEBUG: Workflows with steps: {[{'id': w['id'], 'name': w['name'], 'steps_count': len(w['steps'])} for w in workflows]}")
    return json.dumps(workflows)


@app.route("/workflows/shared", methods=["GET"])
def get_shared():
    """Get all workflows shared with the authenticated user."""
    token, user = getAuth(request)
    workflows = get_shared_workflows(user)
    for w in workflows:
        w["steps"] = get_workflow_steps(w["id"])
    return json.dumps(workflows)


@app.route("/workflows/<int:wid>", methods=["GET"])
def get_single_workflow(wid):
    """Get a specific workflow by ID."""
    token, user = getAuth(request)
    w = verify_workflow_owner(wid, user)
    w["steps"] = get_workflow_steps(wid)
    return json.dumps(w)


@app.route("/workflows", methods=["POST"])
def create_new_workflow():
    """Create a new workflow."""
    token, user = getAuth(request)
    data = json.loads(request.data)
    print(f"DEBUG: POST /workflows - user: {user}, data: {data}")
    uid = username_to_uid(user)
    print(f"DEBUG: username_to_uid returned: {uid}")
    
    # Create workflow
    print(f"DEBUG: About to create_workflow...")
    wid = create_workflow(
        name=data.get("name", "Untitled Workflow"),
        description=data.get("description", ""),
        category=data.get("category", "Custom"),
        owner_uid=uid,
        is_shared=data.get("is_shared", False),
    )
    print(f"DEBUG: Created workflow with ID: {wid}")
    
    # Add steps if provided
    steps = data.get("steps", [])
    print(f"DEBUG: About to add {len(steps)} steps...")
    for i, step in enumerate(steps):
        print(f"DEBUG: Adding step {i+1}: {step}")
        add_workflow_step(
            wid,
            step.get("step_key", ""),
            step.get("step_order", i + 1),
            step.get("step_type", "preprocessing"),
            step.get("display_name", ""),
            step.get("description", ""),
        )
    
    # Immediate verification - direct database check
    print(f"DEBUG: Immediate database verification...")
    from db import execute_query
    direct_check = execute_query("SELECT COUNT(*) FROM workflow WHERE workflowid = %s", (wid,))
    print(f"DEBUG: Direct check - workflow {wid} exists: {direct_check}")
    
    owner_check = execute_query("SELECT owner FROM workflow WHERE workflowid = %s", (wid,))
    print(f"DEBUG: Direct check - workflow {wid} owner: {owner_check}")
    
    # User workflows check
    print(f"DEBUG: About to check user workflows...")
    from db import get_user_workflows
    user_workflows = get_user_workflows(user)
    print(f"DEBUG: Final verification - user workflows: {len(user_workflows)}")
    found_workflow = None
    for wf in user_workflows:
        if wf['id'] == wid:
            found_workflow = wf
            print(f"DEBUG: Found saved workflow: ID {wf['id']}, name: {wf['name']}")
            break
    
    if not found_workflow:
        print(f"DEBUG: ERROR - Workflow {wid} not found in user workflows!")
    
    w = get_workflow(wid)
    w["steps"] = get_workflow_steps(wid)
    print(f"DEBUG: Returning created workflow: {w['name']} (ID: {w['id']}) with {len(w['steps'])} steps")
    return json.dumps(w)


@app.route("/workflows/<int:wid>", methods=["PUT"])
def update_existing_workflow(wid):
    """Update an existing workflow."""
    token, user = getAuth(request)
    print(f"DEBUG: PUT /workflows/{wid} - user: {user}")
    verify_workflow_owner(wid, user, require_write=True)
    data = json.loads(request.data)
    print(f"DEBUG: PUT data: {data}")
    has_steps = "steps" in data
    update_workflow(
        wid,
        name=data.get("name"),
        description=data.get("description"),
        category=data.get("category"),
        is_shared=data.get("is_shared"),
        touch=has_steps,
    )
    print(f"DEBUG: Updated workflow {wid}")
    # Replace steps atomically if provided
    if has_steps:
        print(f"DEBUG: Replacing {len(data['steps'])} steps for workflow {wid}")
        replace_workflow_steps(wid, data["steps"])
    w = get_workflow(wid)
    w["steps"] = get_workflow_steps(wid)
    print(f"DEBUG: Returning updated workflow: {w['name']} (ID: {w['id']}) with {len(w['steps'])} steps")
    return json.dumps(w)


@app.route("/workflows/<int:wid>", methods=["DELETE"])
def delete_existing_workflow(wid):
    """Delete a workflow."""
    token, user = getAuth(request)
    verify_workflow_owner(wid, user, require_write=True)
    delete_workflow(wid)
    return json.dumps({"success": True})


@app.route("/workflows/<int:wid>/execute", methods=["POST"])
def execute_workflow(wid):
    """Execute a workflow by creating a pipeline."""
    token, user = getAuth(request)
    verify_workflow_owner(wid, user)  # Execute is allowed for shared workflows
    data = json.loads(request.data)
    pipeline_name = data.get("name", "Untitled Pipeline")
    slurm_account = data.get("slurm", "default")
    pipeid = create_pipeline_from_workflow(user, wid, pipeline_name, slurm_account)
    if pipeid is None:
        return json.dumps({"error": "Workflow has no steps"}), 400
    steps = get_workflow_steps(wid)
    step_keys = [s["step_key"] for s in steps]
    return json.dumps({"pipeid": pipeid, "step_keys": step_keys})
# -----------workflow API endpoints end----------


@app.route("/getpipe/<id>", methods=["GET", "POST"])
def getpipe(id):
    token, user = getAuth(request)
    test_pipe(id, user)
    return str(get_currentstep(id))
@app.route("/getpipesteps/<id>", methods=["GET", "POST"])
def getpipesteps(id):
    token, user = getAuth(request)
    test_pipe(id, user)
    return json.dumps(new_get_steps(id))


@app.route("/getpipe/<id>/trainstat", methods=["GET", "POST"])
def getpipetrainstat(id):
    token, user = getAuth(request)
    test_pipe(id, user)

    path_to_logs_csv = get_jobdir(digid) + "/multinode_expt.csv"
    logs_dataframe = pd.read_csv(path_to_logs_csv)  # add tapis file wrapper
    if "regression" not in [str(x) for x in pipeline.steps]:
        accuracy = logs_dataframe.iloc[-1]["accuracy"]
        precision = logs_dataframe.iloc[-1]["precision"]
        recall = logs_dataframe.iloc[-1]["recall"]
        f1 = logs_dataframe.iloc[-1]["f1"]
        total_time = logs_dataframe["epoch_time"].sum()
        out = [
            {"title": "accuracy", "stats": str(accuracy), "description": ""},
            {"title": "precision", "stats": str(precision), "description": ""},
            {"title": "recall", "stats": str(recall), "description": ""},
            {"title": "f1", "stats": str(f1), "description": ""},
            {"title": "Total time", "stats": str(total_time), "description": ""},
        ]
    else:
        R2 = logs_dataframe.iloc[-1]["R2"]
        # MSE = logs_dataframe.iloc[-1]['MSE']
        total_time = logs_dataframe["Epoch Time"].sum()
        out = [
            {"title": "R2", "stats": str(R2), "description": ""},
            {"title": "Total time", "stats": str(total_time), "description": ""},
        ]

    return out


@app.route("/getpre/<id>", methods=["GET", "POST"])
def getpre(id):
    token, user = getAuth(request)
    test_pipe(id, user)
    token, user = getAuth(request)
    return get_preprocessed(id)


@app.route("/updatejobs/<id>/<step>", methods=["GET", "POST"])
def updatejobs(id, step):
    token, user = getAuth(request)
    test_pipe(id, user)
    token, user = getAuth(request)
    try:
        update_jobs(user, token, id, step)
    except e:
        print(e)
    return str(get_currentstep(id))


@app.route("/getvi/<id>", methods=["GET", "POST"])
def getvi(id):
    token, user = getAuth(request)
    test_pipe(id, user)
    token, user = getAuth(request)
    return get_vis(id)


@app.route("/setvis/<ids>", methods=["GET", "POST"])
def setvis(ids):
    pipe = get_pipeline(ids)
    pipe.vis.run(ids)
    pipelines = load()
    pipelines = [pipeline for pipeline in pipelines if pipeline.digid != ids]
    pipe.step = 7
    pipelines.append(pipe)
    save(pipelines)


@app.route("/setpre/<ids>", methods=["GET", "POST"])
def setpre(ids):
    data = json.loads(request.data)
    token, user = getAuth(request)
    test_pipe(ids, user)

    data_loc = data["datalo"]
    set_preprocessed(
        ids, data["datalo"], data["geolo"], data["shplo"], data["csvlo"], token
    )
    set_step(ids, 3)
    if data_loc[-1] == "/":
        data_loc = data_loc[0:-1]
    # digidpath = data_loc[0 : data_loc.rfind("/")] + "/harvest_jobs/" + ids
    # os.makedirs(data_loc[0 : data_loc.rfind("/")] + "/harvest_jobs/", exist_ok=True)
    if not has_user_watch_entry(ids):
        Preprocess.run(ids, token)
    return "test"


@app.route("/img-crop/<ids>", methods=["POST"])
def imgcrop(ids):
    data = json.loads(request.data)
    token, user = getAuth(request)
    test_pipe(ids, user)
    set_imgcropped(
        ids,
        data["input_path"],
        data["output_path"],
        data["points"],
        data["system"],
        token,
    )
    set_step(ids, 5)
    ImageCrop.run(
        ids,
        token,
        {
            "input_path": data["input_path"],
            "output_path": data["output_path"],
            "points": data["points"],
            "systemId": data["system"],
        },
    )
    return "test"


@app.route("/extract-frames/<ids>", methods=["POST"])
def extract_frames(ids):
    data = json.loads(request.data)
    token, user = getAuth(request)
    test_pipe(ids, user)

    # NEW: require url be present (non-empty)
    if "url" not in data or not str(data["url"]).strip():
        return jsonify({"error": "Field 'url' is required and cannot be empty."}), 400

    
    set_extract_frames(ids, data["destDir"], data["system"], data["url"], token)
    
    # Start progress with percentcomplete (new)
    set_percentcomplete(ids, "extractframe", 10)



    set_step(ids, 1)

    # NEW: forward url to the job runner
    ExtractFrames.run(ids, token)

    return "test"


@app.route("/save-file/<system>", methods=["POST"])
def save_file(system):
    path = request.args.get("path")
    if not path:
        return "Missing 'path' query parameter", 400

    token, user = getAuth(request)
    file = request.form.get("file")
    if not file:
        return "No file part in the request", 400

    url = f"https://icicleai.tapis.io/v3/files/ops/{system}/{urllib.parse.quote(path, safe='/-_')}"
    headers_post = {"X-Tapis-Token": token}

    # Forward the file as multipart/form-data
    file_stream = io.BytesIO(file.encode())
    files = [("file", (f"ann-{time.time()}.json", file_stream, "application/json"))]
    response = requests.post(url, headers=headers_post, files=files)

    if response.status_code != 200:
        return f"Error saving file: {response.text}", response.status_code
    return "File saved successfully", 200


# Getting a refresh token from the available access token.
def get_refresh_token(access_token, user_name):
    TAPIS_TOKEN_URL = "https://icicleai.tapis.io/v3/tokens"
    headers_post = {"Content-Type": "application/json", "X-Tapis-Token": access_token}
    body_post = {
        "account_type": "user",
        "token_tenant_id": "icicleai",
        "token_username": user_name,
        "generate_refresh_token": True,
        "refresh_token_ttl": 10000,
    }

    try:
        resp_post = requests.post(TAPIS_TOKEN_URL, headers=headers_post, json=body_post)
        resp_post.raise_for_status()
        refresh_token = resp_post.json()["result"]["refresh_token"]["refresh_token"]
        return refresh_token
    except Exception as e:
        return (
            jsonify(
                {
                    "step": "generate_refresh_token",
                    "error": "Failed to obtain refresh token",
                    "details": str(e),
                    "response": resp_post.text if "resp_post" in locals() else None,
                }
            ),
            500,
        )


def get_next_step(ids):
    if has_preprocess_entry(ids):
        return 1
    if has_training_entry(ids):
        return 2


@app.route("/setwatch/<ids>", methods=["GET", "POST"])
def setwatch(ids):
    data = json.loads(request.data)
    token, user = getAuth(request)
    test_pipe(ids, user)
    data_loc = data["datalo"]
    user_name = get_username_from_pipelineid(ids)
    refresh_token = get_refresh_token(token, user_name)
    set_user_watch(ids, refresh_token, data_loc)
    set_step(ids, get_next_step(ids))
    return "test"

@app.route("/get_job_status/<job_id>", methods=["GET"])
def get_job_status(job_id):
    token, user = getAuth(request)
    return get_tapis_job_status(job_id, token)

def get_tapis_job_status(job_id, tapis_token):
    url = f"https://icicleai.tapis.io/v3/jobs/{job_id}"

    headers = {"X-Tapis-Token": tapis_token, "Content-Type": "application/json"}

    response = requests.get(url, headers=headers)

    if response.status_code == 200:
        full_response = response.json()
        result = full_response["result"]
        return {
            "job_id": result.get("uuid"),
            "status": result.get("status"),
            "condition": result.get("condition"),
            "message": result.get("lastMessage"),
            "execSystemOutputDir": result.get("execSystemOutputDir"),
            "execSystemId": result.get("execSystemId")
        }
    else:
        print(f"Error {response.status_code}: {response.text}")
        return None

@app.route("/download_job_logs/<job_id>", methods=["GET"])
def download_job_logs(job_id):   
    token, user = getAuth(request)
    response = get_tapis_job_status(job_id, token)
    if not response:
        return f"Failed to get job status for job_id {job_id}", 500
    exec_system_output_dir = response.get("execSystemOutputDir")
    system = response.get("execSystemId")
    print(f"Job {job_id} output dir: {exec_system_output_dir}, system: {system}")
    if not exec_system_output_dir or not system:
        print(f"No execSystemOutputDir or execSystemId found for job_id {job_id}")
        return f"No execSystemOutputDir found for job_id {job_id}", 404
    try:
        content, mimetype, filename = fetch_file_from_tapis(system, exec_system_output_dir+"/tapisjob.out", token)
        return send_file(
            io.BytesIO(content),
            mimetype=mimetype,
            as_attachment=False,
            download_name=filename,
        )
    except Exception as e:
        abort(500, description=str(e))
    


def initiate_jobs(pipeline_id, actual_token):
    step = get_next_step(pipeline_id)
    harvest_token = get_harvest_token()
    job_status = None
    if step == 1:
        sid = Preprocess.run(pipeline_id, actual_token)
        time.sleep(10)
        job_status = get_tapis_job_status(sid, actual_token)
    if step == 2:
        user_name = auth.get_username(actual_token)
        sid = Semisupervised().run(pipeline_id, harvest_token, user_name)
        time.sleep(10)
        job_status = get_tapis_job_status(sid, harvest_token)
    return job_status


@app.route("/start_watch_task", methods=["POST"])
def start_watch_task():
    TAPIS_TOKEN_URL = "https://icicleai.tapis.io/v3/tokens"
    data = request.json
    data_loc = data.get("data_loc")
    system = data.get("system")
    actual_path = "tapis://" + system + "/" + data_loc
    pipe_id = data.get("pipeline_id")
    pipeline_id = int(pipe_id)
    # Step 2: Use refresh token to get new access token
    refresh_token = get_refresh_token_with_watch_path(actual_path, pipeline_id)
    headers_put = {"Content-Type": "application/json"}
    body_put = {"refresh_token": refresh_token}

    try:
        resp_put = requests.put(TAPIS_TOKEN_URL, headers=headers_put, json=body_put)
        resp_put.raise_for_status()
        access_token_data = resp_put.json()
        actual_token = (
            access_token_data.get("result", {})
            .get("access_token", {})
            .get("access_token")
        )
        job_status = initiate_jobs(pipeline_id, actual_token)
        return job_status
    except Exception as e:
        return (
            jsonify(
                {
                    "step": "refresh_access_token",
                    "error": "Failed to refresh access token",
                    "details": str(e),
                    "response": resp_put.text if "resp_put" in locals() else None,
                }
            ),
            500,
        )


def call_openpass(tapis_token: str, tapis_directory: str):
    url = (
        "http://10.43.195.204:30080/cgi-bin/callms.py?ms=i54292openpass&port=54292&path=/cgi-bin/&state=user&code=user&page=runDigiAgri.py&p1=flyDigiagri&p3="
        + tapis_token
        + "&p4="
        + tapis_directory
    )

    # Optional: minimal browser-like header
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})

    with urllib.request.urlopen(req, timeout=15) as response:
        result = response.read().decode(errors="ignore")
        print(result)


@app.route("/enable_digag_mode", methods=["GET", "POST"])
def enable_digag_mode():
    data = json.loads(request.data)
    token, user = getAuth(request)
    dir_path = data["datadir"]
    print(f"Enabling digag mode for dir: {dir_path}")
    call_openpass(token, dir_path)
    print("done")
    return "test"


@app.route("/settrain/<ids>", methods=["GET", "POST"])
def settrain(ids):
    data = json.loads(request.data)
    token, user = getAuth(request)
    test_pipe(ids, user)
    print(data)
    lr = data["l"]
    bs = data["b"]
    labels = data["label"]
    epochs = data["epoch"]
    gpus = data["gpu"]
    algo = data["alg"]
    model = data["mode"]
    data_loc = ""
    if "regression" not in algo:
        arg_list = (
            "--ssl "
            + algo
            + " --model "
            + model
            + " --lr "
            + str(lr)
            + " --bs "
            + str(bs)
            + " --epochs "
            + str(epochs)
            + " --labels "
            + str(labels)
        )
    else:
        labels = 0
        arg_list = "--ssl " + algo + " --bs " + str(bs) + " --epochs " + str(epochs)
    set_step(ids, 7)
    # TODO change for tapis files
    if "datadir" in data.keys() and data["datadir"]:
        data_loc = data["datadir"]
    print(data_loc)
    if "jsonfile" in data.keys():
        set_training(ids, arg_list, gpus, labels, data_loc, token, data["jsonfile"])
        if not has_user_watch_entry(ids):
            Semisupervised().run(ids, token, user)
    else:
        set_training(ids, arg_list, gpus, labels, data_loc, token)
    # TODO set args and {os.getenv('USER')}@osc.edu values
    set_percentcomplete(digid, "training", 20)

    return "test"


@app.route("/label/<ids>", methods=["GET", "POST"])
def labeler(ids):
    token, user = getAuth(request)
    test_pipe(ids, user)
    data = json.loads(request.data)
    datadir = get_data_dir(ids)
    list_of_files = []
    # headers = {"X-Tapis-Token": token}
    # url = f"https://icicleai.tapis.io/v3/files/ops/{get_data_dir(ids).replace('tapis://','')}"
    # response = requests.get(url, headers=headers)
    # for file_path in response.json()["result"]:
    # check if current file_path is a file
    #    if file_path["type"] == "file":
    # add filename to listV
    #        list_of_files.append(file_path["name"])
    # TODO might be able to send the download name of a file and use that instead of this mapping function
    # labeled = {}
    # labels = data["labels"]
    # imgs = data["imgs"]
    # imgs = [img for index, img in enumerate(imgs) if index%2==0 ]
    # newimgs = []
    # for img in imgs:
    #    newimgs.append([list_of_files[x] for x in img])

    # for idx, label in enumerate(labels):
    #    labeled[label] = newimgs[idx]

    url = f"https://icicleai.tapis.io/v3/files/ops/{get_jobdir(ids).replace('tapis://','')}/labelled_image_info.json"
    headers = {"X-Tapis-Token": token}
    rdata = {"file": f"{json.dumps(data)}"}
    print(url)
    print(json.dumps(rdata))
    response = requests.post(url, files=rdata, headers=headers)
    print(response.content)
    Semisupervised().run(ids, token, user)
    return "T"


@app.route("/getimgs/<digid>", methods=["GET", "POST"])
def get_imgs(digid):
    # TODO get all images in datadir
    token, user = getAuth(request)
    test_pipe(digid, user)
    headers = {"X-Tapis-Token": token}
    url = f"https://icicleai.tapis.io/v3/files/ops/{get_data_dir(digid).replace('tapis://','')}"
    print(url)
    response = requests.get(url, headers=headers)
    list_of_files = []
    for file_path in response.json()["result"]:
        # check if current file_path is a file
        if file_path["type"] == "file":
            # add filename to listV
            list_of_files.append(file_path["name"])
    res = {"img": list_of_files, "num": get_numlabels(digid)}

    return json.dumps(res)


@app.route("/get_imgs_batch/<digid>/<system>", methods=["POST"])
def get_imgs_batch(digid, system):
    """Accept a JSON body {"files": [...paths...]} and return all images
    base64-encoded in a single response, fetching them in parallel."""
    from concurrent.futures import ThreadPoolExecutor, as_completed

    token, user = getAuth(request)
    data = request.get_json(force=True)
    file_paths: list = data.get("files", [])

    def fetch_and_encode(file_path: str) -> dict:
        img_url_clean = file_path.replace("tapis://", "").lstrip("/")
        headers = {"X-Tapis-Token": token}
        url = f"https://icicleai.tapis.io/v3/files/content/{system}/{img_url_clean}"
        try:
            response = requests.get(url, headers=headers, timeout=30)
            if response.status_code != 200:
                return {"path": file_path, "error": f"HTTP {response.status_code}"}

            con = response.content
            mimetype = response.headers.get("Content-Type", "application/octet-stream")
            filename = os.path.basename(img_url_clean)

            is_tif = mimetype.lower() == "image/tiff" or filename.lower().endswith((".tif", ".tiff"))
            if is_tif:
                try:
                    nparr = np.frombuffer(con, np.uint8)
                    img_np = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
                    if img_np is not None:
                        success, encoded_image = cv2.imencode(
                            ".jpeg", img_np, [int(cv2.IMWRITE_JPEG_QUALITY), 90]
                        )
                        if success:
                            con = encoded_image.tobytes()
                            mimetype = "image/jpeg"
                except Exception as e:
                    print(f"TIFF conversion failed for {filename}: {e}")

            return {
                "path": file_path,
                "data": base64.b64encode(con).decode("utf-8"),
                "mime": mimetype,
            }
        except Exception as e:
            return {"path": file_path, "error": str(e)}

    with ThreadPoolExecutor(max_workers=min(10, len(file_paths) or 1)) as executor:
        results = list(executor.map(fetch_and_encode, file_paths))

    return jsonify({"images": results})


## Function to retrieve all images in the given directory
@app.route("/get-imgs-in-dir/<digid>/<system>", methods=["GET", "POST"])
def get_imgs_in_dir(digid, system):

    token, user = getAuth(request)
    dir = request.args.get("dir")
    n = request.args.get("n")
    supported_extensions = [".JPEG", ".JPG", ".PNG", ".TIF", ".TIFF"]
    
    headers = {"X-Tapis-Token": token}
    url = f"https://icicleai.tapis.io/v3/files/ops/{system}/{urllib.parse.quote(dir, safe='/-_')}"
    
    offset = 0
    list_of_files = []
    count = 0
    n = int(n) if n is not None else 50000
    completed = False
    
    while not completed:
        
        response = requests.get(url, headers=headers, params={"offset": offset, "limit": 1000})
        if response.status_code != 200:
            break
        
        results = response.json().get("result", [])
        if not results:
            break
        for file_path in results:
            if count >= n:
                completed = True
                break
                # check if current file_path is a file
            if file_path["type"] == "file" and (
                file_path["name"].upper().endswith(tuple(supported_extensions))
            ):
            # add filename to listV
                list_of_files.append(file_path["path"])
                count += 1
        if len(results) < 1000:  # last page reached
            completed = True    

        offset += 1000
            
    return json.dumps({"imgs": list_of_files})


@app.route("/geojson/<id>/<token>")
def geojson(id, token):
    # token, user = getAuth(request)
    print(token)
    user = auth.get_username(token)
    test_pipe(id, user)
    pipe = get_pipeline(id)
    # f = open("/home/lieber.31/tmps/harvest_jobs/2024-8-7-20-5-26/out/geo.json")
    f = "tapis://mri//scratch/lieber.31/jobs/9b988e45-fc1a-4617-a108-453766166f84-007/archive/vis/geo.json"
    system, path = get_tapis_system_file(f)
    data = TapisDownload(system, path, token)

    geojson = json.loads(data)

    for x in geojson["features"]:
        hold = heatmap_helper(x["properties"]["Plot_No"], id, token)
        x["label"] = hold[0]
        x["properties"]["prediction"] = hold[1]
    return geojson


@app.route("/getvis/<ids>/<token>")
def vis(ids, token):
    # token, user = getAuth(request)
    user = auth.get_username(token)

    test_pipe(ids, user)

    DATA_URL = "/geojson/{0}/{1}".format(ids, token)
    # LAND_COVER = [[[-123.0, 49.196], [-123.0, 49.324], [-123.306, 49.324], [-123.306, 49.196]]]
    # NEW DATA
    LAND_COVER = [
        [
            [-83.6666215, 39.854444],
            [-83.6667536, 39.8530905],
            [-83.6653217, 39.8529711],
            [-83.665191, 39.8543584],
            [-83.6666215, 39.854444],
        ]
    ]
    INITIAL_VIEW_STATE = pdk.ViewState(
        latitude=39.854444,
        longitude=-83.6666215,
        zoom=18,
        max_zoom=24,
        pitch=0,
        bearing=0,
    )

    polygon = pdk.Layer(
        "PolygonLayer",
        LAND_COVER,
        stroked=False,
        # processes the data as a flat longitude-latitude pair
        get_polygon="-",
        get_fill_color=[0, 0, 0, 20],
    )
    ICON_URL = "https://img.icons8.com/plasticine/100/000000/marker.png"
    icon_data = {
        # Icon from Wikimedia, used the Creative Commons Attribution-Share Alike 3.0
        # Unported, 2.5 Generic, 2.0 Generic and 1.0 Generic licenses
        "url": ICON_URL,
        "width": 242,
        "height": 242,
        "anchorY": 242,
    }

    data = pd.read_json("./marker.json")
    data["icon_data"] = None
    for i in data.index:
        data["icon_data"][i] = icon_data
    icon = pdk.Layer(
        type="IconLayer",
        data=data,
        getIcon="icon_data",
        get_size=4,
        size_scale=15,
        get_position=["lon", "lat"],
        pickable=True,
    )

    geojson = pdk.Layer(
        "GeoJsonLayer",
        DATA_URL,
        opacity=0.1,
        fillOpacity=0.1,
        stroked=False,
        filled=True,
        extruded=False,
        wireframe=False,
        get_elevation="10",
        get_fill_color="[0, 255/properties.prediction,0]",
        get_line_color=[255, 255, 255],
        pickable=True,
    )
    DATA_URL = "/tiles/" + str(ids) + f"/{token}" + "/{z}/{x}/{-y}.png"
    pdk.settings.custom_libraries = [
        {
            "libraryName": "MyTileLayerLibrary",
            "resourceUri": "https://cdn.jsdelivr.net/gh/agressin/pydeck_myTileLayer@master/dist/bundle.js",
        }
    ]

    tile = pdk.Layer("MyTileLayer", DATA_URL)

    r = pdk.Deck(
        layers=[tile, geojson, polygon, icon],
        map_style="road",
        initial_view_state=INITIAL_VIEW_STATE,
    )

    h = r.to_html(as_string=True)
    q = (
        h[: h.index('"@@type": "GeoJsonLayer",')]
        + " onClick:(info, event) => window.open('http://localhost:5173/pipeline/"
        + str(ids)
        + "/visualization/gallery/1','_blank'),\n"
        + h[h.index('"@@type": "GeoJsonLayer",') :]
    )
    return render_template("vis.html", html=q)


def heatmap_helper(plotid, ids, token):
    # TODO change later
    path = get_jobdir(ids) + "/result.json"
    system, path = get_tapis_system_file(path)

    inf_result = TapisDownload(system, path, token)
    result_json = json.loads(inf_result)
    imgs = [""]
    for x in result_json:
        if plotid in x["img"]:
            imgs.append(x["label"])
    imgs2 = [""]
    for x in result_json:
        if plotid in x["img"]:
            imgs2.append(x["prediction"])

    unique, counts = np.unique(imgs, return_counts=True)
    index = np.argmax(counts)
    unique2, counts2 = np.unique(imgs2, return_counts=True)
    index2 = np.argmax(counts2)
    return [unique[index], unique2[index2]]


def getplotid(img):
    geo = json.load(geojson())
    for x in geo["features"]:
        if x["properties"]["Plot_No"] in img:
            return x["properties"]["Plot_No"]


@app.route("/tiles/<ids>/<token>/<z>/<x>/<y>")
def tiles(ids, token, z, y, x):
    # token, user = getAuth(request)
    user = auth.get_username(token)
    test_pipe(ids, user)
    path = get_jobdir(ids) + f"/vis/{z}/{x}/{y}"
    print(path)
    path = f"tapis://mri//scratch/lieber.31/jobs/9b988e45-fc1a-4617-a108-453766166f84-007/archive/vis/{z}/{x}/{y}"
    system, path = get_tapis_system_file(path)
    print(f"system {system}")
    print(f"path {path}")
    filebuff = TapisDownload(system, path, token, img=True)
    im = Image.open(io.BytesIO(filebuff))
    im = im.convert("RGB")
    buffered = io.BytesIO()
    im.save(buffered, format="JPEG")
    buffered.seek(0)
    return send_file(
        buffered,
        mimetype="image/jpeg",
        as_attachment=True,
        download_name="%s.jpg" % y,
    )


@app.route("/api/pipeline/<pipeId>/inf/ds_dir", methods=["GET"])
def pipeInfDSDir(pipeId):
    print("pipeId: ", pipeId)
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    p = get_data_dir(pipeId)
    return jsonify({"ds_dir": p})


@app.route("/api/pipeline/<pipeId>/inf/models_avl", methods=["GET"])
def pipeInfModelsAvl(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    models = get_inference_models(user)
    print(f"models: {models}")
    return jsonify({"models": models})


@app.route("/api/pipeline/<pipeId>/inf/upload_model", methods=["POST"])
def pipeInfUploadModel(pipeId):
    print("pipeId: ", pipeId)
    data = request.json
    model_config = data["model_config"]

    parse_uploaded_model(model_config)

    return jsonify({"status": "success"})


@app.route("/api/pipeline/<pipeId>/inf/submit", methods=["POST"])
def pipeInfSubmit(pipeId):
    """
    request.json:  {'inferenceTask': 'Growth Stage Classification', 'field': 'NorthWest_corn', 'InfBackend': 'TensorRT', 'dataset': '6_10_2024_NorthWest_corn_preprocessed', 'model': 'Growth_Stage_ViT', 'useGPU': False, 'useQuantization': False, 'useCustomModel': False, 'uploadModelPath': ''}
    """
    print("pipeId: ", pipeId)
    rj: dict = request.json
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    print(f'tapis://{rj["datasystem"]}/{rj["dataloc"]}')
    set_inference(
        pipeId, rj["model"], f'tapis://{rj["datasystem"]}/{rj["dataloc"]}', token
    )

    rj["jobdir"] = get_jobdir(pipeId)

    job_info = {"out": get_jobdir(pipeId), "id": pipeId}
    job_info = {"out": rj["jobdir"], "id": pipeId}

    print("dataset_dir: ", rj["dataloc"])
    print("job_info: ", job_info)

    # rj["dataset_dir"] = pathlib.Path(rj["dataset_dir"]).absolute().__str__()

    # rj["jobdir"] = pathlib.Path(rj["jobdir"]).absolute().__str__()
    set_inference_model(pipeId, rj["model"])
    set_step(pipeId, 9)  # inference
    set_infresult(pipeId, get_jobdir(pipeId) + "/result.json")

    print("request.json: ", rj)
    # inf_worker = InfWorker(config=rj, sbatchinf=job_info)
    # inf_worker.init()
    # inf_worker.run()
    Inference().run(pipeId, token)
    return jsonify({"status": "success"})


__GALLERY_CARDS_PER_PAGE = 24
# __SORT_GALLERY_RESULT_BY = None
# __SORT_GALLERY_RESULT_BY = "label"
__SORT_GALLERY_RESULT_BY = "prediction"


@app.route("/api/pipeline/<pipeId>/vis/gallery/<page>", methods=["GET"])
def pipeGalleryData(pipeId, page):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    job_dir = get_jobdir(pipeId)

    with open(job_dir + "/result.json", "r") as f:
        infResult = json.load(f)
    if __SORT_GALLERY_RESULT_BY:
        infResult = sorted(infResult, key=lambda x: x[__SORT_GALLERY_RESULT_BY])

    start_idx = (int(page) - 1) * __GALLERY_CARDS_PER_PAGE
    end_idx = int(page) * __GALLERY_CARDS_PER_PAGE
    items = infResult[start_idx:end_idx]
    ls = []
    ls = [
        {
            "imgURL": item["img"],
            "label": item["label"],
            "prediction": item["prediction"],
            "latency": item["latency"],
        }
        for item in items
    ]
    return jsonify(ls)


@app.route("/api/pipeline/<pipeId>/vis/gallery/total", methods=["GET"])
def pipeGalleryTotalPage(pipeId):
    # return the total number of pages
    # l = 100

    token, user = getAuth(request)
    test_pipe(pipeId, user)
    p = get_data_dir(pipeId)

    l = len(os.listdir(p))
    x = math.ceil(l / __GALLERY_CARDS_PER_PAGE)
    return jsonify(x)


@app.route("/api/<pipeId>/img/<path:imgURL>", methods=["GET"])
def getImg(pipeId, imgURL):
    print("imgURL: ", imgURL)
    # e.g. 0230516_northwest_corn_101B_sony_cropped_1120_0.jpeg"
    token, user = getAuth(request)
    test_pipe(pipeId, user)

    ds_dir = get_data_dir(pipeId)
    tmp = ds_dir + "/" + imgURL
    im = Image.open(tmp)
    im = im.convert("RGB")
    buffered = io.BytesIO()
    im.save(buffered, format="JPEG")
    buffered.seek(0)
    return send_file(
        buffered,
        mimetype="image/jpeg",
        as_attachment=True,
        download_name="%s.jpg" % imgURL,
    )


# ---------------heat map show changes------

if not hasattr(fiona, "path"):
    fiona.path = types.SimpleNamespace()


class ParsedPath:
    def __init__(self, uri: str):
        self.archive = None
        self.path = uri

    @classmethod
    def from_uri(cls, uri: str):
        return cls(uri)


fiona.path.ParsedPath = ParsedPath

TAPIS_BASE = "https://icicleai.tapis.io"


@app.route("/api/standalone/<jobId>/heatmap/missing", methods=["GET"])
def standalone_missing(jobId):
    token, user = getAuth(request)
    test_pipe(jobId, user)

    uri = get_jobdir(jobId)
    system_id, rel = get_tapis_system_file(uri)
    heatmap_rel = f"{rel}/heatmap_output"

    list_url = f"{TAPIS_BASE}/v3/files/ops/{system_id}/{heatmap_rel}"
    resp = requests.get(list_url, headers={"X-Tapis-Token": token})
    if resp.status_code == 404:

        return jsonify([]), 200
    if resp.status_code != 200:
        abort(resp.status_code, f"Failed to list heatmap_output: {resp.text}")

    entries = resp.json().get("result", [])
    if not any(
        e["type"] == "file" and e["name"] == "missing_images.txt" for e in entries
    ):
        return jsonify([]), 200

    content_url = (
        f"{TAPIS_BASE}/v3/files/content/{system_id}/{heatmap_rel}/missing_images.txt"
    )
    r = requests.get(content_url, headers={"X-Tapis-Token": token})
    if r.status_code != 200:
        abort(r.status_code, f"Failed to fetch missing_images.txt: {r.text}")

    lines = [ln for ln in r.text.splitlines() if ln.strip()]
    return jsonify(lines), 200


@app.route("/api/standalone/<jobId>/heatmap/labels", methods=["GET"])
def standalone_labels(jobId):
    token, _ = getAuth(request)
    uri = get_jobdir(jobId)

    system_id, rel = get_tapis_system_file(uri)
    heatmap_rel = f"{rel}/heatmap_output"
    print(heatmap_rel)
    url = f"{TAPIS_BASE}/v3/files/ops/{system_id}/{heatmap_rel}"
    print("-----final-----")
    print(url)
    print(f"[labels] GET {url}", flush=True)
    resp = requests.get(url, headers={"X-Tapis-Token": token})
    if resp.status_code == 404:
        return jsonify([]), 200
    if resp.status_code != 200:
        return jsonify({"error": resp.text}), resp.status_code
    entries = resp.json().get("result", [])
    labels = [
        e["name"][:-10]
        for e in entries
        if e.get("type") == "dir" and e["name"].endswith("_shapefile")
    ]
    return jsonify(labels), 200


@app.route("/api/standalone/<jobId>/heatmap/geojson/<label>", methods=["GET"])
def standalone_geojson(jobId, label):
    token, _ = getAuth(request)
    uri = get_jobdir(jobId)
    system_id, rel = get_tapis_system_file(uri)
    base_rel = f"{rel}/heatmap_output/{label}_shapefile"
    list_url = f"{TAPIS_BASE}/v3/files/ops/{system_id}/{base_rel}"
    print(f"[geojson] LIST {list_url}", flush=True)
    resp = requests.get(list_url, headers={"X-Tapis-Token": token})
    if resp.status_code == 404:
        return jsonify({"error": "Label not found"}), 404
    if resp.status_code != 200:
        return jsonify({"error": resp.text}), resp.status_code
    parts = [e["name"] for e in resp.json().get("result", []) if e["type"] == "file"]
    shp = f"{label}_heatmap.shp"
    if shp not in parts:
        return jsonify({"error": "Shapefile missing"}), 404
    with tempfile.TemporaryDirectory() as td:
        for fname in parts:
            file_url = f"{TAPIS_BASE}/v3/files/content/{system_id}/{base_rel}/{fname}"
            print(f"[geojson] GET {file_url}", flush=True)
            r2 = requests.get(file_url, headers={"X-Tapis-Token": token})
            r2.raise_for_status()
            open(os.path.join(td, fname), "wb").write(r2.content)
        gdf = gpd.read_file(os.path.join(td, shp)).to_crs("EPSG:4326")
    
    
    features = []
    for idx, row in gdf.iterrows():
        geom_dict = row.geometry.__geo_interface__
        count_value = row.get("count", row.get("crop_count", row.get("pt_count", 0)))
        spray_value = row.get("spray_deci", row.get("res_deci", "Unknown"))
        res_deci = row.get("res_deci", "")
        res_pct = row.get("res_pct", row.get("avg_residue_pct", row.get("avg_res", 0)))
        feature = {
            "type": "Feature",
            "geometry": geom_dict,
            "properties": {
                "count": int(count_value) if count_value is not None else 0,
                "spray_deci": str(spray_value),
                "res_deci": str(res_deci) if res_deci is not None else "",
                "res_pct": float(res_pct) if res_pct is not None else 0.0,
            }
        }
        features.append(feature)
    
    geojson = {
        "type": "FeatureCollection",
        "features": features
    }
    return jsonify(geojson), 200


@app.route("/api/standalone/<jobId>/heatmap/download/<label>", methods=["GET"])
def standalone_heatmap_download(jobId, label):
    token = request.headers.get("Tapis-Token")
    if not token:
        return jsonify({"error": "Missing Tapis-Token header"}), 401
    try:

        jobdir = get_jobdir(jobId)
        system_id, rel = get_tapis_system_file(jobdir)
        output_path = f"{rel}/heatmap_output/{label}_shapefile"

        zipped_content = TapisDownload(system_id, output_path, token, zipped=True)

        return send_file(
            io.BytesIO(zipped_content),
            as_attachment=True,
            download_name=f"{label}_shapefile.zip",
            mimetype="application/zip",
        )
    except Exception as e:
        print(f"Download error for jobId={jobId}, label={label}: {e}")
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route("/api/standalone/<jobId>/heatmap/download-farm/<label>", methods=["GET"])
def standalone_farm_boundary_download(jobId, label):
    token = request.headers.get("Tapis-Token")
    if not token:
        return jsonify({"error": "Missing Tapis-Token header"}), 401
    try:

        jobdir = get_jobdir(jobId)
        system_id, rel = get_tapis_system_file(jobdir)
        output_path = f"{rel}/heatmap_output/{label}_farm_boundary"

        zipped_content = TapisDownload(system_id, output_path, token, zipped=True)

        return send_file(
            io.BytesIO(zipped_content),
            as_attachment=True,
            download_name=f"{label}_farm_boundary.zip",
            mimetype="application/zip",
        )
    except Exception as e:
        print(f"Download error for jobId={jobId}, label={label}: {e}")
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/api/standalone/<pipeId>/heatmap/config", methods=["GET"])
def getHeatmapConfig(pipeId):
    """Get the spray configuration for a heatmap pipeline"""
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    config = get_shapefile_config(pipeId)
    if not config or len(config) < 14:
        return jsonify({
            "generatorMode": "detection",
            "sprayMode": "binary",
            "levels": [],
            "thresholds": [],
            "gridWidth": 30,
            "gridHeight": 30,
            "fovWidthFt": 29.0,
            "fovHeightFt": 22.0,
            "gpsOffsetXFt": 0.0,
            "gpsOffsetYFt": 0.0,
            "imageWidthPx": 4000,
            "imageHeightPx": 3000
        }), 200
    
    json_path, img_dir, grid_width, grid_height, spray_mode, spray_levels, spray_thresholds, generator_mode, fov_width_ft, fov_height_ft, gps_offset_x_ft, gps_offset_y_ft, image_width_px, image_height_px = config
    
    return jsonify({
        "generatorMode": generator_mode,
        "sprayMode": spray_mode,
        "levels": spray_levels,
        "thresholds": spray_thresholds,
        "gridWidth": grid_width if grid_width is not None else 30,
        "gridHeight": grid_height if grid_height is not None else 30,
        "fovWidthFt": fov_width_ft if fov_width_ft is not None else 29.0,
        "fovHeightFt": fov_height_ft if fov_height_ft is not None else 22.0,
        "gpsOffsetXFt": gps_offset_x_ft if gps_offset_x_ft is not None else 0.0,
        "gpsOffsetYFt": gps_offset_y_ft if gps_offset_y_ft is not None else 0.0,
        "imageWidthPx": image_width_px if image_width_px is not None else 4000,
        "imageHeightPx": image_height_px if image_height_px is not None else 3000
    }), 200


# -------------heatmap changes end ---------------------------


@app.errorhandler(400)
def handle_bad_request(e):
    msg = getattr(e, "description", str(e))
    return jsonify({"error": msg}), 400


@app.route("/api/pipeline/<pipeId>/shapefile/generate", methods=["GET", "POST"])
def shapefile_configure(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    if request.method == "GET":
        return jsonify({"status": "success"}), 200
    
    payload = request.get_json()
    if not payload or "jsonPath" not in payload or "imgDir" not in payload:
        abort(400, "Must provide { jsonPath, imgDir }")
    json_path = payload["jsonPath"].strip()
    img_dir = payload["imgDir"].strip()
    try:
        arr = json.loads(TapisDownload(*get_tapis_system_file(json_path), token))
        if not isinstance(arr, list):
            raise ValueError("top-level JSON must be an array")
        for idx, rec in enumerate(arr):
            if not isinstance(rec, dict):
                raise ValueError(f"entry #{idx} not an object")
            if "img" not in rec or "label" not in rec:
                raise ValueError(f"entry #{idx} missing 'img' or 'label'")
    except Exception as e:
        abort(400, f"JSON format mismatch: {e}")
    system_id, rel = get_tapis_system_file(img_dir)
    url = f"{TAPIS_BASE}/v3/files/ops/{system_id}/{rel}"
    resp = requests.get(url, headers={"X-Tapis-Token": token})
    if resp.status_code != 200:
        abort(400, f"Image directory not found: {img_dir}")
    set_shapefile_config(pipeId, json_path, img_dir)
    return jsonify({"status": "configured"}), 200


@app.route("/api/pipeline/<pipeId>/heatmap/status", methods=["GET"])
def pipeHeatmapStatus(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    sid = get_heatmapjob(pipeId)
    if not sid:
        return jsonify({"state": "NOT_STARTED", "percentComplete": 0}), 200
    r = requests.get(f"{TAPIS_BASE}/v3/jobs/{sid}", headers={"X-Tapis-Token": token})
    if r.status_code != 200:
        return jsonify({"state": "RUNNING", "percentComplete": 0}), 200
    status = r.json().get("result", {}).get("status", "")
    if status == "FINISHED":
        return jsonify({"state": "FINISHED", "percentComplete": 100}), 200
    if status in ("FAILED", "CANCELLED"):
        return jsonify({"state": "FAILED", "percentComplete": 0}), 200
    return jsonify({"state": status, "percentComplete": 0}), 200


@app.route("/api/pipeline/<pipeId>/heatmap/submit", methods=["POST"])
def pipeHeatmapSubmit(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)

    try:
        execute_query(
            "INSERT INTO heatmap (parentpipeline, percentcomplete, tapisjob, cost, json_path, img_dir, grid_width, grid_height, spray_mode, spray_levels, spray_thresholds) "
            "VALUES (%s, 0, '', 0, '', '', 30, 30, 'binary', '[]', '[]')",
            (pipeId,),
        )
    except Exception as e:
        print(f"Heatmap entry may already exist for pipeline {pipeId}: {e}")

    data = request.get_json() or {}

    system_id = data.get("systemId", "").strip()
    raw_json = data.get("jsonPath", "").strip()
    raw_imgs = data.get("imgDir", "").strip()
    generator_mode = (data.get("generatorMode", "detection") or "detection").strip().lower()
    grid_width = data.get("gridWidth", 30)
    grid_height = data.get("gridHeight", 30)
    spray_mode = data.get("sprayMode", "binary")
    spray_levels = data.get("sprayLevels", [])
    spray_thresholds = data.get("sprayThresholds", [])
    fov_width_ft = data.get("fovWidthFt", 29.0)
    fov_height_ft = data.get("fovHeightFt", 22.0)
    gps_offset_x_ft = data.get("gpsOffsetXFt", 0.0)
    gps_offset_y_ft = data.get("gpsOffsetYFt", 0.0)
    image_width_px = data.get("imageWidthPx", 4000)
    image_height_px = data.get("imageHeightPx", 3000)

    if generator_mode not in ("detection", "residue"):
        abort(400, f"Unsupported generatorMode '{generator_mode}'")

    try:
        grid_width = int(grid_width)
        grid_height = int(grid_height)
    except (TypeError, ValueError):
        abort(400, "gridWidth and gridHeight must be integers")
    if grid_width <= 0 or grid_height <= 0:
        abort(400, "gridWidth and gridHeight must be greater than 0")

    try:
        image_width_px = int(image_width_px)
        image_height_px = int(image_height_px)
    except (TypeError, ValueError):
        abort(400, "imageWidthPx and imageHeightPx must be integers")
    if image_width_px <= 0 or image_height_px <= 0:
        abort(400, "imageWidthPx and imageHeightPx must be greater than 0")

    try:
        fov_width_ft = float(fov_width_ft)
        fov_height_ft = float(fov_height_ft)
        gps_offset_x_ft = float(gps_offset_x_ft)
        gps_offset_y_ft = float(gps_offset_y_ft)
    except (TypeError, ValueError):
        abort(400, "Camera calibration values must be numeric")
    if fov_width_ft <= 0 or fov_height_ft <= 0:
        abort(400, "fovWidthFt and fovHeightFt must be greater than 0")

    if generator_mode == "detection" and (spray_mode or "").strip().lower() == "custom":
        if not isinstance(spray_levels, list) or not isinstance(spray_thresholds, list):
            abort(400, "sprayLevels and sprayThresholds must be lists for custom spray mode")
        if len(spray_levels) == 0:
            abort(400, "At least one custom spray level is required")
        if len(spray_levels) != len(spray_thresholds):
            abort(400, "sprayLevels and sprayThresholds must have the same length")

        normalized_names = []
        numeric_thresholds = []
        for name, thr in zip(spray_levels, spray_thresholds):
            nm = str(name).strip()
            if not nm:
                abort(400, "Custom spray level names cannot be empty")
            normalized_names.append(nm.lower())
            try:
                numeric_thresholds.append(float(thr))
            except (TypeError, ValueError):
                abort(400, "Custom spray thresholds must be numeric")

        if len(set(normalized_names)) != len(normalized_names):
            abort(400, "Custom spray level names must be unique")

        for i in range(1, len(numeric_thresholds)):
            if not (numeric_thresholds[i] > numeric_thresholds[i - 1]):
                abort(400, "Custom spray thresholds must be strictly increasing and cannot be equal")

    if not raw_json or not system_id:
        abort(
            400,
            f"systemId and jsonPath are required. Received: systemId='{system_id}', jsonPath='{raw_json}'",
        )

    if generator_mode == "detection" and not raw_imgs:
        abort(400, "imgDir is required for detection mode")

    json_src = f"{raw_json.lstrip('/')}"
    img_src = f"{raw_imgs.lstrip('/')}" if raw_imgs else ""


    set_shapefile_config(
        pipeId,
        json_src,
        img_src,
        grid_width,
        grid_height,
        spray_mode,
        spray_levels,
        spray_thresholds,
        generator_mode=generator_mode,
        fov_width_ft=fov_width_ft,
        fov_height_ft=fov_height_ft,
        gps_offset_x_ft=gps_offset_x_ft,
        gps_offset_y_ft=gps_offset_y_ft,
        image_width_px=image_width_px,
        image_height_px=image_height_px
    )

    base_uri = get_jobdir(pipeId)
    if not base_uri:
        path_for_jobdir = img_src if generator_mode == "detection" else json_src
        src_with_sys = f"{system_id}/{path_for_jobdir.lstrip('/')}"
        uri_to_make = make_jobdir(src_with_sys, pipeId, token)
        base_uri = uri_to_make
        execute_query(
            "UPDATE pipeline SET jobdir = %s WHERE pipelineid = %s", (base_uri, pipeId)
        )
        verify_system, verify_rel = get_tapis_system_file(base_uri)
        verify_url = f"{TAPIS_BASE}/v3/files/ops/{verify_system}/{verify_rel}"
        for _ in range(5):
            verify_resp = requests.get(
                verify_url,
                headers={"X-Tapis-Token": token},
            )
            if verify_resp.status_code == 200:
                break
            time.sleep(2)

    sid = Heatmap().run(digid=pipeId, token=token)

    return jsonify({"heatmapJobId": sid}), 200


# -------------heatmap changes end ---------------------------

# --------------- object detection changes -------------------

@app.route("/get_object_detection_pipeline/<id>", methods=["GET"])
def get_od_pipeline(id):
    token, user = getAuth(request)
    return get_object_detection_pipeline(id)

@app.route("/get-object-detection-pipeline/<pipeId>", methods=["GET"])
def getObjectDetectionPipeline(pipeId):
    token, user = getAuth(request)
    pipeline = get_object_detection_pipeline(pipeId)
    if not pipeline:
        abort(404, f"Pipeline not found: {pipeId}")
    print(pipeline)
    data = {
        'id': pipeline[0],
        'system': pipeline[10],
        'srcImgDir': pipeline[1],
        'annotationFilePath': pipeline[3],
        'queryImagePath': pipeline[7],
        'model_ids': pipeline[5],
        'method': pipeline[4],
        'device': pipeline[7],
        'outputDir': pipeline[2],
        'cropSize': pipeline[6],
        'generateClassSupportJobId': pipeline[9],
        'classSupportsPath': pipeline[11],
        'current_query_image_configuration': pipeline[12],
        'name': pipeline[14],
        'crop_sizes': pipeline[15],
        'model_names': pipeline[16],
    }
    if data['current_query_image_configuration'] and data['current_query_image_configuration'] != 0:
        query_image_configuration = get_query_image_configuration(data['current_query_image_configuration'])
        if query_image_configuration:
            # print(f"Fetched query image configuration: {query_image_configuration}")
            data['query_image_configuration'] = {
                'id': query_image_configuration[0],
                'objectnessThreshold': query_image_configuration[1],
                'nmsIoUThreshold': query_image_configuration[2],
                'similarityThreshold': query_image_configuration[3],
                'queryImagePath': query_image_configuration[4],
                'outputDir': query_image_configuration[5],
                'device': query_image_configuration[6],
                'method': query_image_configuration[7],
                'objectnessThresholdJobId': query_image_configuration[9],
                'detectionJobId': query_image_configuration[10],
                'system': query_image_configuration[11],
                'object_feature_tensor_file_path': query_image_configuration[12],
                'name' : query_image_configuration[14],
                'proposer_ids': query_image_configuration[15],
                'embedder_ids': query_image_configuration[16],
                'is_sahi': query_image_configuration[17],
                'tile_size': query_image_configuration[18],
                'overlap_ratio': query_image_configuration[19],
                'batch_size': query_image_configuration[20],
                'proposer_models': query_image_configuration[21] if len(query_image_configuration) > 21 else "",
                'embedder_models': query_image_configuration[22] if len(query_image_configuration) > 22 else "",
                'class_support_paths': query_image_configuration[23] if len(query_image_configuration) > 23 else "",
                'proposal_tensor_paths': query_image_configuration[24] if len(query_image_configuration) > 24 else "",
            }
            
    return jsonify(data), 200

@app.route("/generate_class_supports/<ids>", methods=["POST"])
def generate_class_supports(ids):
    optimize_crop_size = request.args.get("optimize_crop_size", "false").lower() == "true"
    print("done fetching args")
    data = json.loads(request.data)
    token, user = getAuth(request)
    secret = None
    try:
        secret = read_vault_secret("hftoken", user, token, False)
    except Exception as e:
        print(f"Error reading vault secret: {e}")
        
    models = []
    if optimize_crop_size:
        print("Optimizing crop size, skipping model downloads")
        models = ["owlv2"]
    else :     
        try :   
            for model_id in data.get("model_ids", "").split(","):
                response = patra_download_mc(model_id, token, data["newPatra"] if "newPatra" in data else False)
                if isinstance(response, tuple):
                    print(f"Error fetching model {model_id}: {response[0]}")
                    continue

                model_data = response.get_json() if hasattr(response, 'get_json') else response
                models.append(model_data.get("ai_model", {}).get("name", ""))        
        except Exception as e:
            print(f"Error occurred while downloading models: {e}")
    print(f"Fetched model names: {models}")  
        
    body = {
            "srcImgDir": data["srcImgDir"],
            "annotationFilePath": data["annotationFilePath"],
            "system": data["system"],
            "method": data["method"],
            "cropSize": data["cropSize"],
            "device": data["device"],
            "outputDir": data["outputDir"],
            "model_ids": data.get("model_ids", ""),
            "name": data.get("name", ""),
            "crop_sizes": data.get("crop_sizes", "1024"),
            "model_names": ",".join(models) if models else "",
            "modelName": data.get("modelName", ""),
        }
    if not optimize_crop_size:
        create_object_detection_entry(ids, body)
        print("Created new object detection entry")
    else :
        cropSize = 1024
        if 'cropSize' not in body or not isinstance(body['cropSize'], (int)):
            if 'cropSize' in body and isinstance(body['cropSize'], str):
                try:
                    parsed_list = json.loads(body['cropSize'])
                    if isinstance(parsed_list, list) and parsed_list:
                        cropSize = int(parsed_list[0])
                except (json.JSONDecodeError, ValueError, IndexError):
                    cropSize = 1024
                    pass
        else :
            cropSize = body['cropSize']        
        update_object_detection(ids, {"cropSize": cropSize, "crop_sizes": data.get("crop_sizes", "1024")})
        print("Updated object detection entry")
    
    body["models"] = models
    res = ObjectDetectionClassSupports.run(
        ids,
        token,
        body,
        secret
    )
    return res

@app.route("/object-detection/<pipeid>/<id>", methods=["POST"])
def object_detection(pipeid, id):
    data = json.loads(request.data)
    token, user = getAuth(request)
    secret = None
    try:
        secret = read_vault_secret("hftoken", user, token, False)
    except Exception as e:
        print(f"Error reading vault secret: {e}")
        
    embedder_names, proposer_names = [], []
    embedder_ids_str = ""
    proposer_ids_str = ""
    
    try :
        # Parse comma-separated embedder model IDs
        if "embedder_ids" in data and data["embedder_ids"]:
            embedder_ids = [mid.strip() for mid in data["embedder_ids"].split(",") if mid.strip()]
            embedder_ids_str = ",".join(embedder_ids)  # Preserve original IDs
            for model_id in embedder_ids:
                response = patra_download_mc(model_id, token, data["newPatra"] if "newPatra" in data else False)
                if isinstance(response, tuple):
                    print(f"Error fetching embedder model {model_id}: {response[0]}")
                else:
                    model_data = response.get_json() if hasattr(response, 'get_json') else response
                    model_name = model_data.get("ai_model", {}).get("name", "")
                    if model_name:
                        embedder_names.append(model_name)
        
        # Parse comma-separated proposer model IDs
        if "proposer_ids" in data and data["proposer_ids"]:
            proposer_ids = [mid.strip() for mid in data["proposer_ids"].split(",") if mid.strip()]
            proposer_ids_str = ",".join(proposer_ids)  # Preserve original IDs
            for model_id in proposer_ids:
                response = patra_download_mc(model_id, token, data["newPatra"] if "newPatra" in data else False)
                if isinstance(response, tuple):
                    print(f"Error fetching proposer model {model_id}: {response[0]}")
                else:
                    model_data = response.get_json() if hasattr(response, 'get_json') else response
                    model_name = model_data.get("ai_model", {}).get("name", "")
                    if model_name:
                        proposer_names.append(model_name)
    except Exception as e:
        print(f"Error occurred while downloading embedder/proposer models: {e}")
    
        
    body = {
            "id": id,
            "queryImagePath": data["queryImagePath"],
            "system": data["system"],
            "method": data["method"],
            "device": data["device"],
            "outputDir": data["outputDir"],
            "objectnessThreshold": data["objectnessThreshold"],
            "similarityThreshold": data["similarityThreshold"],
            "nmsIoUThreshold": data["nmsIoUThreshold"],
            "is_query_dir": data['is_query_dir'],
            "name": data["name"],
            "batch_size": data.get("batchSize", 4),
            "tile_size": data.get("tileSize", 960),
            "overlap_ratio": data.get("overlapRatio", 0.2),
            "embedder_ids": data.get("embedder_ids", "4"),
            "proposer_ids": data.get("proposer_ids", "1"),
            "is_sahi": data.get("is_sahi", False),
            "is_query_dir": data.get("is_query_dir", False),
            "embedder_models": ",".join(embedder_names) if embedder_names else "",
            "proposer_models": ",".join(proposer_names) if proposer_names else ""
        }
    
    if int(id) == 0:
        print("Creating new query image configuration")
        create_query_image_configuration(pipeid, body)
        
    else:
        print("Updating existing query image configuration")
        update_query_image_configuration(id, body)   
    
    if int(id) == 0:
        id = get_latest_query_image_configuration_id(pipeid, data['od_id'])
        body['id'] = id
        print(f"Fetched latest query image configuration id: {id}") 
    
    # Preserve original model IDs before converting to names
    body["embedder_ids"] = ",".join(embedder_names) if embedder_names else ""
    body["proposer_ids"] = ",".join(proposer_names) if proposer_names else ""
    
    res = ObjectDetection.run(
        pipeid,
        token,
        body,
        secret
    )
    
    return res

@app.route("/object-classification/<pipeid>/<od_id>", methods=["POST"])
def object_classification(pipeid, od_id):
    data = json.loads(request.data)
    token, user = getAuth(request)
    secret = None
    try:
        secret = read_vault_secret("hftoken", user, token, False)
    except Exception as e:
        print(f"Error reading vault secret: {e}")
        
    
    body = {
            "id": data['id'],
            "queryImagePath": data["queryImagePath"],
            "system": data["system"],
            "outputDir": data["outputDir"],
            "objectnessThreshold": data["objectnessThreshold"],
            "similarityThreshold": data["similarityThreshold"],
            "class_support_paths": data["class_support_paths"],
            "proposal_tensor_paths": data["proposal_tensor_paths"],
            "is_query_dir": data['is_query_dir'],
            "name": data.get("name", ""),
        }
    update_query_image_configuration(body['id'], body)
    models =[]
    if data['class_support_paths']:
        for path in data['class_support_paths'].split(" "):
            filename = path.split("/")[-1]  # Get the last part of the path (the filename)
            components = filename.split("_")  # Split the filename by underscores
            model = components[2] if len(components) > 2 else ""
            if model:
                models.append(model)
    body["models"] = " ".join(models)  
    body["name"] = data["name"]      
    res = ObjectClassification.run(
        pipeid,
        token,
        body,
        secret
    )
    return res


@app.route("/update_class_support_tensor_file_path/<ids>", methods=["POST"])
def update_class_support_tensor_file_path(ids):
    data = json.loads(request.data)
    token, user = getAuth(request)
    class_support_tensor_file_path = data["class_support_tensor_file_path"]
    crop_size = data["crop_size"]
    update_object_detection(ids, {"class_supports_tensor_file_path": class_support_tensor_file_path, "cropSize": crop_size})
    return jsonify({"message": "Class support tensor file path updated."}), 200

@app.route("/get_all_query_image_configurations/<pipeId>", methods=["GET"])
def get_all_query_image_configurations(pipeId):
    token, user = getAuth(request)
    return jsonify(get_all_query_configurations(pipeId)), 200

@app.route("/update_current_query_image_configuration/<pipeId>/<configId>", methods=["POST"])
def update_current_query_image_configuration(pipeId, configId):
    token, user = getAuth(request)
    data = json.loads(request.data)
    if update_query_image_configuration(configId, data):
        return jsonify({"message": "Current query image configuration updated."}), 200
    return jsonify({"message": "Failed to update current query image configuration."}), 400

@app.route("/update_object_detection_entry/<pipeId>", methods=["POST"])
def update_object_detection_entry(pipeId):
    token, user = getAuth(request)
    data = json.loads(request.data)
    if update_object_detection(pipeId, data):
        return jsonify({"message": "Object detection entry updated."}), 200
    return jsonify({"message": "Failed to update object detection entry."}), 400

# ------------------------------------------------------------

@app.route("/cancel-job/<pipeId>", methods=["GET"])
def cancelCurrentJob(pipeId):
    token, user = getAuth(request)
    cur_step = get_currentstep(pipeId)

    job = None
    if cur_step == 2:
        job = "extractframe"
    elif cur_step == 4:
        job = "preprocess"
    elif cur_step == 6:
        job = "imgcrop"
    elif cur_step == 8:
        job = "Training"
    elif cur_step == 10:
        job = "Inference"
    elif cur_step == 12:
        job = "Visualization"
    if job:
        res = execute_query(
            f"select tapisjob from {job} where parentpipeline= {pipeId}", None
        )
        jobId = res[0][0]
        if not jobId:
            return jsonify({"message": "No job found to cancel"}), 404
        print("JobId to be cancelled : " + jobId)
        response = requests.post(
            url=f"https://icicleai.tapis.io/v3/jobs/{jobId}/cancel",
            headers={"X-Tapis-Token": token},
        )
        if response.status_code == 200:
            decrement_step(pipeId)
        else:
            return jsonify({"message": "Job cancellation failed."}), 404
    else:
        return jsonify({"message": f"Job cannot be cancelled."}), 200
    return jsonify({"message": f"Job {job} cancelled."}), 200


def test_pipe(pipeline, user):
    # try:
    is_user_pipeline(pipeline, user)


# except Exception as e:
#    print(e)
#    print("test")
#    abort(403, description="Tapis Authentication has failed please log back in")


def getAuth(request):
    try:
        token = request.headers.get("Tapis-Token")
        if not token:
            print("No Tapis-Token header found")
            print("Available headers:", dict(request.headers))
            abort(401, description="Missing Tapis-Token header")
        
        print(f"Token being used: {token[:20]}...")  # Show first 20 chars for debugging
        username = auth.get_username(token)
        return token, username
    except Exception as e:
        print(f"Authentication error: {e}")
        print("Request headers:", dict(request.headers))
        abort(403, description="Tapis Authentication has failed please log back in")


# ----------------- object_detector code------------
@app.route("/api/pipeline/<pipeId>/object_detector/configure", methods=["GET", "POST"])
def object_detector_configure(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    if request.method == "GET":
        
        config = get_object_detector_config(pipeId)
        if config:
            return jsonify({"status": "success", "config": config}), 200
        else:
            return jsonify({"status": "error", "message": "No object detector configuration found"}), 404
    
    # POST method
    payload = request.get_json()
    if not payload or "class_configs" not in payload:
        abort(400, "Must provide { class_configs }")
    
    class_configs = payload["class_configs"]
    confidence_threshold = payload.get("confidence_threshold", 0.1)
    input_path = payload.get("input_path", "")
    system = payload.get("system", "expanse-tapis")
    model_name = str(payload.get("model_name", "") or "").strip()
    if not model_name:
        abort(400, "model_name is required")

    if not class_configs or not isinstance(class_configs, list) or len(class_configs) == 0:
        abort(400, "At least one class configuration is required")
    
    if not input_path.strip():
        abort(400, "Input path is required")
    
    for i, config in enumerate(class_configs):
        if not config.get("class_name") or not config.get("search_terms"):
            abort(400, f"Class {i+1} must have class_name and search_terms")
        
        if isinstance(config["search_terms"], str):
            config["search_terms"] = [term.strip() for term in config["search_terms"].split(",") if term.strip()]
    
    set_object_detector_config(
        pipeId,
        class_configs,
        confidence_threshold,
        input_path.strip(),
        system,
        model_name=model_name,
    )
    return jsonify({"status": "configured"}), 200

@app.route("/api/pipeline/<pipeId>/object_detector/status", methods=["GET"])
def object_detector_status(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)

    cfg = get_object_detector_config(pipeId)
    model_name = cfg.get("model_name", "") if cfg else ""

    sid = get_object_detectorjob(pipeId)
    if not sid:
        return jsonify(
            {"state": "NOT_STARTED", "percentComplete": 0, "model_name": model_name}
        ), 200
    r = requests.get(f"{TAPIS_BASE}/v3/jobs/{sid}", headers={"X-Tapis-Token": token})
    if r.status_code != 200:
        return jsonify(
            {"state": "RUNNING", "percentComplete": 0, "model_name": model_name}
        ), 200
    status = r.json().get("result", {}).get("status", "")
    if status == "FINISHED":
        return jsonify(
            {"state": "FINISHED", "percentComplete": 100, "model_name": model_name}
        ), 200
    if status in ("FAILED", "CANCELLED"):
        return jsonify(
            {"state": "FAILED", "percentComplete": 0, "model_name": model_name}
        ), 200
    return jsonify(
        {"state": status, "percentComplete": 0, "model_name": model_name}
    ), 200

@app.route("/api/pipeline/<pipeId>/object_detector/submit", methods=["POST"])
def object_detector_submit(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    jobdir = get_jobdir(pipeId)
    if not jobdir:
        config = get_object_detector_config(pipeId)
        system = config.get('system', 'expanse-tapis') if config else 'expanse-tapis'
        input_path = config.get('input_path', '') if config else ''
        
        if not input_path:
            raise ValueError("No input path configured for object detector")
        
        input_src = f"{input_path.lstrip('/')}"
        input_src_with_sys = f"{system}/{input_src.lstrip('/')}"
        jobdir = make_jobdir(input_src_with_sys, pipeId, token)
       
        execute_query(
            "UPDATE pipeline SET jobdir = %s WHERE pipelineid = %s",
            (jobdir, pipeId)
        )
    
    try:
        execute_query(
            "INSERT INTO object_detector (parentpipeline, percentcomplete, tapisjob, cost, class_configs, confidence_threshold, output_dir, results_json, model_name) "
            "VALUES (%s, 0, '', 0, '[]', 0.1, '', '', '')",
            (pipeId,),
        )
    except Exception as e:
        pass
        execute_query(
            "UPDATE object_detector SET percentcomplete=0, tapisjob='', cost=0, results_json='' WHERE parentpipeline=%s",
            (pipeId,)
        )

    submit_cfg = get_object_detector_config(pipeId)
    if not submit_cfg:
        return jsonify({"status": "error", "message": "No object detector configuration"}), 400
    od_name = str(submit_cfg.get("model_name", "") or "").lower()
    hf_token = None
    if "sam3" in od_name.replace(" ", "") or "sam 3" in od_name:
        raw_hf = read_vault_secret("hftoken", user, token, False)
        hf_token = raw_hf if isinstance(raw_hf, str) and raw_hf.strip() else None
        if not hf_token:
            return jsonify(
                {
                    "status": "error",
                    "message": "This model needs a Hugging Face token in the vault (secret name hftoken with HF_TOKEN).",
                }
            ), 400

    object_detector = ObjectDetector()
    job_id = object_detector.run(pipeId, token, hf_token=hf_token)

    return jsonify({"status": "success", "job_id": job_id}), 200

@app.route("/api/pipeline/<pipeId>/object_detector/download", methods=["GET"])
def object_detector_download(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    uri = get_jobdir(pipeId)
    system_id, rel = get_tapis_system_file(uri)
    object_detector_rel = f"{rel}/object_detector_output/overall_results.json"
    
    try:
        content = TapisDownload(system_id, object_detector_rel, token)
        return Response(content, mimetype="application/json")
    except Exception as e:
        abort(500, f"Failed to download results: {str(e)}")

@app.route("/api/pipeline/<pipeId>/steps", methods=["GET"])
def get_pipeline_steps(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    steps = get_steps(pipeId)
    return jsonify(steps)

@app.route("/api/pipeline/<pipeId>/object_detector/paths", methods=["GET"])
def object_detector_paths(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    try:
        jobdir = get_jobdir(pipeId)
        if not jobdir:
            return jsonify({"error": "No job directory found"}), 404
            
        system_id, rel = get_tapis_system_file(jobdir)
        
        config = get_object_detector_config(pipeId)
        if not config:
            return jsonify({"error": "No object detector configuration found"}), 404
            
        input_path = config.get('input_path', '')
        system = config.get('system', '')
        
      
        json_path = f"/{rel}/object_detector_output/overall_results.json"
     
        images_path = input_path
        annotated_images_path = f"/{rel}/object_detector_output/annotated"
        
        
        
        return jsonify({
            "jsonPath": json_path,
            "imagesPath": images_path,
            "annotatedImagesPath": annotated_images_path,
            "model_name": config.get("model_name", ""),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ------------classifier code----------
@app.route("/api/pipeline/<pipeId>/classifier/configure", methods=["GET", "POST"])
def classifier_configure(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    if request.method == "GET":
        config = get_classifier_config(pipeId)
        if config:
            return jsonify({"status": "success", "config": config}), 200
        else:
            return jsonify({"status": "error", "message": "No classifier configuration found"}), 404
    
    payload = request.get_json()
    if not payload or "class_configs" not in payload:
        abort(400, "Must provide { class_configs }")
    
    class_configs = payload["class_configs"]
    input_json_path = payload.get("input_json_path", "")
    input_images_dir = payload.get("input_images_dir", "")
    system = payload.get("system", "expanse-tapis")
    model_name = str(payload.get("model_name", "") or "").strip()
    if not model_name:
        abort(400, "model_name is required")
    
    if not class_configs or not isinstance(class_configs, list) or len(class_configs) == 0:
        abort(400, "At least one class configuration is required")
    
    if not input_json_path.strip():
        abort(400, "Input JSON path is required")
    
    if not input_images_dir.strip():
        abort(400, "Input images directory is required")
    
    for i, config in enumerate(class_configs):
        if not config.get("class_name"):
            abort(400, f"Class {i+1} must have class_name")
        if not config.get("source_image_path"):
            abort(400, f"Class {i+1} must have source_image_path")
        if not config.get("crop_coordinates") or not isinstance(config.get("crop_coordinates"), list) or len(config.get("crop_coordinates")) != 4:
            abort(400, f"Class {i+1} must have crop_coordinates as [x1, y1, x2, y2]")
    
    set_classifier_config(
        pipeId,
        class_configs,
        input_json_path.strip(),
        input_images_dir.strip(),
        system,
        model_name=model_name,
    )
    return jsonify({"status": "configured"}), 200

@app.route("/api/pipeline/<pipeId>/classifier/status", methods=["GET"])
def classifier_status(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    cfg = get_classifier_config(pipeId)
    model_name = cfg.get("model_name", "") if cfg else ""

    sid = get_classifierjob(pipeId)
    if not sid:
        return jsonify({"state": "NOT_STARTED", "percentComplete": 0, "model_name": model_name}), 200
    r = requests.get(f"{TAPIS_BASE}/v3/jobs/{sid}", headers={"X-Tapis-Token": token})
    if r.status_code != 200:
        return jsonify({"state": "RUNNING", "percentComplete": 0, "model_name": model_name}), 200
    status = r.json().get("result", {}).get("status", "")
    if status == "FINISHED":
        return jsonify({"state": "FINISHED", "percentComplete": 100, "model_name": model_name}), 200
    if status in ("FAILED", "CANCELLED"):
        return jsonify({"state": "FAILED", "percentComplete": 0, "model_name": model_name}), 200
    return jsonify({"state": status, "percentComplete": 0, "model_name": model_name}), 200

@app.route("/api/pipeline/<pipeId>/classifier/submit", methods=["POST"])
def classifier_submit(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    submit_cfg = get_classifier_config(pipeId)
    if not submit_cfg:
        return jsonify({"status": "error", "message": "No classifier configuration found"}), 400
    cl_name = str(submit_cfg.get("model_name", "") or "").lower()

    raw_hf = read_vault_secret("hftoken", user, token, False)
    hf_token = raw_hf if isinstance(raw_hf, str) and raw_hf.strip() else None
    if ("dinov3" in cl_name or "dino" in cl_name) and not hf_token:
        return jsonify(
            {
                "status": "error",
                "message": "This classifier needs a Hugging Face token in vault secret 'hftoken' (key HF_TOKEN).",
            }
        ), 400

    jobdir = get_jobdir(pipeId)
    if not jobdir:
        config = submit_cfg
        system = config.get('system', 'expanse-tapis') if config else 'expanse-tapis'
        input_images_dir = config.get('input_images_dir', '') if config else ''
        
        if not input_images_dir:
            raise ValueError("No input images directory configured for classifier")
        
        if input_images_dir.startswith("tapis://"):
            input_src_with_sys = input_images_dir.replace("tapis://", "").lstrip('/')
        else:
            input_src = f"{input_images_dir.lstrip('/')}"
            input_src_with_sys = f"{system}/{input_src.lstrip('/')}"
        jobdir = make_jobdir(input_src_with_sys, pipeId, token)
       
        execute_query(
            "UPDATE pipeline SET jobdir = %s WHERE pipelineid = %s",
            (jobdir, pipeId)
        )
    
    try:
        execute_query(
            "INSERT INTO classifier (parentpipeline, percentcomplete, tapisjob, cost, class_configs, similarity_threshold, input_json_path, input_images_dir, output_dir, results_json, model_name) "
            "VALUES (%s, 0, '', 0, '[]', 0.0, '', '', '', '', '')",
            (pipeId,),
        )
    except Exception as e:
        pass
        execute_query(
            "UPDATE classifier SET percentcomplete=0, tapisjob='', cost=0, results_json='' WHERE parentpipeline=%s",
            (pipeId,)
        )

    classifier = Classifier()
    job_id = classifier.run(pipeId, token, hf_token=hf_token)
   
    
    return jsonify({"status": "success", "job_id": job_id}), 200

@app.route("/api/pipeline/<pipeId>/classifier/download", methods=["GET"])
def classifier_download(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    uri = get_jobdir(pipeId)
    system_id, rel = get_tapis_system_file(uri)
    classifier_rel = f"{rel}/classifier_result.json"
    
    try:
        content = TapisDownload(system_id, classifier_rel, token)
        return Response(content, mimetype="application/json")
    except Exception as e:
        abort(500, f"Failed to download results: {str(e)}")

@app.route("/api/pipeline/<pipeId>/classifier/paths", methods=["GET"])
def classifier_paths(pipeId):
    token, user = getAuth(request)
    test_pipe(pipeId, user)
    
    try:
        jobdir = get_jobdir(pipeId)
        if not jobdir:
            return jsonify({"error": "No job directory found"}), 404
            
        system_id, rel = get_tapis_system_file(jobdir)
        
        config = get_classifier_config(pipeId)
        if not config:
            return jsonify({"error": "No classifier configuration found"}), 404
        
        json_path = f"/{rel}/classifier_result.json"
        output_images_base = f"/{rel}/classifier_output"
        
        class_configs = config.get('class_configs', [])
        class_folders = {}
        for class_cfg in class_configs:
            class_name = class_cfg.get('class_name', '')
            if class_name:
                class_folders[class_name] = f"{output_images_base}/{class_name}"
        
        return jsonify({
            "jsonPath": json_path,
            "outputImagesBase": output_images_base,
            "classFolders": class_folders,
            "model_name": config.get("model_name", ""),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500
# -----------end classifier code----------

###### Patra Model Cards #########        

@app.route("/patra/list", methods=["GET"])
def patra_list():
    """Proxy for Patra model card list to avoid browser CORS restrictions."""
    
    print("Received request for Patra model card list")
    new = request.args.get("new", "false").lower() == "true"
    token, user = getAuth(request)
    
    try:
        BASE = PATRA_BASE_NEW if new else PATRA_BASE
        url = f"{BASE}/modelcards" if new else f"{BASE}/list"

        headers = {"X-Tapis-Token": token} 
        res = requests.get(url, headers=headers)
        if res.status_code != 200:
            return jsonify({"message": "Failed to fetch Patra model cards"}), 404
        return res.json()

    except Exception as e:
        print(f"Error fetching Patra models: {e}")
        return jsonify({"error": str(e)}), 502

@app.route("/patra/download_mc/<mc_id>", methods=["GET"])
def patra_download_mc(mc_id: str):
    token, user = getAuth(request)
    new = request.args.get("new", "false").lower() == "true"
    return patra_download_mc(mc_id, token, new=new)

def patra_download_mc(mc_id: str, token: str, new: bool = False):
    """Proxy for Patra model card detail to avoid browser CORS restrictions."""
  
    if not mc_id:
        return jsonify({"error": "id param required"}), 400
    try:
        BASE = PATRA_BASE_NEW if new else PATRA_BASE
        url = f"{BASE}/modelcard/{mc_id}" if new else f"{BASE}/list/{mc_id}"
        
        headers = {"X-Tapis-Token": token} 
        res = requests.get(url, headers=headers)
        print(f"Fetched model card {mc_id} with status code {res.status_code} .. {res}")
        if res.status_code != 200:
            return jsonify({"message": "Failed to fetch Patra model card"}), 404
        return jsonify(res.json())
    except Exception as e:
        return jsonify({"error": str(e)}), 502  
    
# def getModelType(model: dict) -> str:
#     return model[]

########################################  

######### Vault Integration #########

@app.route("/api/vault/secret/<secret_name>", methods=["POST"])
def create_vault_secret(secret_name):
    token, user = getAuth(request)
    data = request.get_json(force=True)
    url = f"{TAPIS_BASE}/v3/security/vault/secret/user/{secret_name}"
    headers = {
        "X-Tapis-Token": token,
        "Content-Type": "application/json"
    }
    payload = {
        "tenant": "icicleai",
        "user": user,
        "data": data.get("data", {})
    }
    try:
        resp = requests.post(url, headers=headers, json=payload)
        return jsonify(resp.json()), resp.status_code
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/vault/secret/<secret_name>", methods=["GET"])
def read_vault_secret_mask(secret_name):
    token, user = getAuth(request)
    try:
        res = read_vault_secret(secret_name, user, token)
        if res is not None:
            return jsonify({"secret": res}), 200
        else:
            return jsonify({"error": "Secret not found"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500    
    
    

def read_vault_secret(secret_name, user, token, mask: bool = True):
    
    url = f"{TAPIS_BASE}/v3/security/vault/secret/user/{secret_name}?tenant=icicleai&user={user}"
    headers = {"X-Tapis-Token": token}
    try:
        resp = requests.get(url, headers=headers) 
        resp_json = json.loads(resp.content)

        if resp.status_code == 200 and "result" in resp_json:
            secret_data = resp_json["result"].get("secretMap", {}).get("HF_TOKEN", None)
            if mask:
                masked_data = secret_data[:3] + "*****************" if secret_data and len(secret_data) > 3 else None
                return masked_data
            else :
                return secret_data
        else:
            return None

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/vault/secret/<secret_name>", methods=["DELETE"])
def destroy_vault_secret(secret_name):
    token, user = getAuth(request)
    url = f"{TAPIS_BASE}/v3/security/vault/secret/destroy/user/{secret_name}"
    headers = {
        "X-Tapis-Token": token,
        "Content-Type": "application/json"
    }
    payload = {
        "tenant": "icicleai",
        "user": user,
        "versions": []
    }
    try:
        resp = requests.post(url, headers=headers, json=payload)
        return jsonify(resp.json()), resp.status_code
    except Exception as e:
        return jsonify({"error": str(e)}), 500

######################################

if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="End2End testing",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )
    parser.add_argument(
        "--asr_model_type",
        type=str,
        default="s2t",
        help="asr model type: wav2vec2, s2t",
    )
    parser.add_argument(
        "--asr_model",
        type=str,
        default="asr/model/small_s2t_d1675_with_timit_50_2l/final",
        help="asr model path from current working directory, for hugging face model, insert name of model as per huggingface guide",
    )
    parser.add_argument(
        "--asr_processor",
        type=str,
        default="./asr/s2t-small-processor",
        help="asr processor path from current working directory, for hugging face model, insert name of model as per huggingface guide",
    )
    parser.add_argument(
        "--asr_sample_rate", type=int, default=16000, help="Sample rate for ASR"
    )
    parser.add_argument(
        "--nlu_base",
        type=str,
        default="bert-base-uncased",
        help="nlu model type: jointbert, stackprop (not supported as of now)",
    )
    parser.add_argument(
        "--nlu_model",
        type=str,
        default="nlu/model/bert-base-uncased-aftersplit-03-27-1-repl",
        help="nlu model path from current working directory",
    )
    parser.add_argument(
        "--nlu_labels",
        type=str,
        default="./nlu/model/bert-base-uncased-aftersplit-03-27-1-repl/labels-1-repl.csv",
        help="path from current working directory to nlu labels file",
    )
    parser.add_argument(
        "--batch_size", type=int, default=1, help="batch size to test on (32,64,etc)"
    )
    parser.add_argument(
        "--use_timit",
        type=bool,
        default=False,
        help="Add timit asr dataset to current dataset",
    )
    parser.add_argument(
        "--num_workers",
        type=int,
        default=20,
        help="Number of workers to use to make dataloader",
    )
    # parser.add_argument('--test_path', type=str, default='dataset/test.json', \
    # help='Path to test json from current working directory')
    parser.add_argument(
        "--device", type=str, default="cpu", help="device to use: cpu or cuda"
    )
    parser.add_argument("--host", type=str, help="the IP of host to run flask server")
    parser.add_argument(
        "--port", type=int, default=11111, help="the port to run flask server on"
    )
    parser.add_argument(
        "--interactive",
        type=int,
        default=0,
        help="flag to enable interactive version of SAI that requires host and port from the user",
    )

    args = parser.parse_args()

   
    if args.interactive:
        print(
            "Interactive mode is activated with Host: "
            + args.host
            + " and port: "
            + str(args.port)
        )
        print(type(args.host))
        print(type(args.port))
        app.run(host=args.host, port=args.port, threaded=False)
    else:
        print("passenger mode is activated by default")
        app.run(threaded=True, port=11111, host="0.0.0.0")
        
  
      
