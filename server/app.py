import logging
import math
import os
import pathlib
import re
import sys
from typing import List
import zipfile
import tempfile
import datetime

from regex import R
from DatasetManager import DatasetManager
from InfResult import InfResult, resultEntry, __random_result
from InfWorker import *
from PipelineManager import PipelineManager
from flask import Flask, jsonify, request, send_file
from flask_cors import CORS


app = Flask(__name__)
cors = CORS(app, origins="*")


# PARAMS
__GALLERY_CARDS_PER_PAGE = 24
# __SORT_GALLERY_RESULT_BY = None
# __SORT_GALLERY_RESULT_BY = "label"
__SORT_GALLERY_RESULT_BY = "prediction"

# Setup for development


logger = logging.getLogger("hv_server_logger")
logger.setLevel(logging.DEBUG)
formatter = logging.Formatter("%(asctime)s - %(name)s - %(levelname)s - %(message)s")
file_handler = logging.FileHandler("hv_inf.log")
file_handler.setFormatter(formatter)
file_handler.setLevel(logging.DEBUG)
stream_handler = logging.StreamHandler(sys.stdout)
stream_handler.setFormatter(formatter)
stream_handler.setLevel(logging.DEBUG)
logger.addHandler(file_handler)
logger.addHandler(stream_handler)


# create a pipeline #2
PM = PipelineManager()
PM.create_pipeline()
PM.create_pipeline()
PM.create_pipeline()
logger.info(f"len of pipelineManager: {len(PM)}")
# pipe = PM[2]
# pipe.step = 0
# create a dataset #0
DM = DatasetManager()
DM.fetch_avl_datasets()

# pipe.ds = ds
# pipe.result = __random_result(ds)
# pipe.result = InfResult(ds)
# pipe.result.load_local_result("./static/Inf_results/inf_job20240521115524/new_result.json")


@app.route("/api/pipeline/new", methods=["POST"])
def pipeNew():
    print("request.json: ", request.json)
    newID = PM.create_pipeline()
    print("new pipeID: ", newID.pipeID)
    return jsonify({"pipeID": newID.pipeID})


@app.route("/api/pipeline/<pipeId>/step", methods=["GET"])
def pipeStep(pipeId):
    print("pipeId: ", pipeId)
    pipe = PM[int(pipeId)]
    return jsonify({"step": pipe.step})


@app.route("/api/pipeline/<pipeId>/trainingStat", methods=["GET"])
def pipeTrainingStat(pipeId):
    print("pipeId: ", pipeId)
    return jsonify(
        {
            "time": 123,
            "avg_time": 65.2,
            "best_acc": 0.888,
            "best_precision": 0.859,
            "loss_img": "",
            "acc_img": "",
        }
    )


@app.route("/api/pipeline/<pipeId>/pre/submit", methods=["POST"])
def pipePreSubmit(pipeId):
    print("pipeId: ", pipeId)
    print("request.json: ", request.json)

    # request.json:  {'field': 'NorthWest_corn', 'task': 'Full Field Scan', 'dataset': '6_10_2024_NorthWest_corn', 'useCustomDataset': False, 'uploadDatasetPath': ''}

    pipe = PM[int(pipeId)]

    ds_name = request.json["dataset"] + "_preprocessed"
    raw_dir = "static/uploads/dataset/raw" + pipeId
    pre_dir = raw_dir  # TODO: implement the preprocessing
    ds = DM.create_dataset(ds_name, raw_dir, pre_dir)
    pipe.ds = ds
    print("pipe.ds raw len:", pipe.ds.len_raw())
    pipe.step = (
        1  # preprocessing #TODO inmplment the preprocessing, or jump to the next step
    )
    return jsonify({"status": "success"})


@app.route("/api/pipeline/<pipeId>/download/<fileType>", methods=["GET"])
def pipeDownload(pipeId, fileType):
    # return the zipped file. Only for pre_dataset, labeled_dataset, inf_result,and trained_model

    print("pipeId: ", pipeId)
    print("fileType: ", fileType)

    pipe = PM[int(pipeId)]
    mapping = {
        "pre_dataset": pipe.ds.pre_dir,
        "labeled_dataset": "",  # TODO
        "trained_model": "../inf_server/model/"
        + pipe.inf_worker.config["model"],  # TODO
        "inf_result": pipe.inf_worker.result_js_path,
    }

    target = pathlib.Path(mapping[fileType]).resolve()
    dir = target.parent.__str__()
    os.makedirs("./tmp/", exist_ok=True)
    r = datetime.datetime.now().strftime("%Y-%m-%d-%H-%M-%S")
    file = pathlib.Path(f"./tmp/{pipeId}_{fileType}_{r}.zip")

    os.system(f"cd {dir} && zip -r {file.absolute().__str__()} {target.name.__str__()}")
    return send_file(
        file.absolute().__str__(),
        as_attachment=True,
        download_name=f"{pipeId}_{fileType}_{r}.zip",
    )


@app.route("/api/pipeline/<pipeId>/inf/submit", methods=["POST"])
def pipeInfSubmit(pipeId):
    """
    request.json:  {'inferenceTask': 'Growth Stage Classification', 'field': 'NorthWest_corn', 'InfBackend': 'TensorRT', 'dataset': '6_10_2024_NorthWest_corn_preprocessed', 'model': 'Growth_Stage_ViT', 'useGPU': False, 'useQuantization': False, 'useCustomModel': False, 'uploadModelPath': ''}
    """
    print("pipeId: ", pipeId)
    print("request.json: ", request.json)
    rj: dict = request.json

    pipe = PM[int(pipeId)]
    pipe.ds = DM.get_dataset(rj["dataset"])

    rj["dataset_dir"] = pipe.ds.pre_dir

    pipe.inf_worker = InfWorker(pipe.ds, config=rj)
    pipe.inf_worker.init()
    pipe.inf_worker.run()
    pipe.step = 6  # inference
    return jsonify({"status": "success"})


@app.route("/api/pipeline/<pipeId>/training/submit", methods=["POST"])
def pipeTrainSubmit(pipeId):
    """
    request.json:  {'LearningRate': 0.0001, 'BatchSize': 64, 'NumLabelsPerClass': 50, 'NumTrainingEpochs': 10, 'NumGPUs': 16, 'TrainingAlgorithm': 'Fixmatch (Semi-Supervised)', 'ModelSelection': 'vit_base_patch16_224'}
    """
    print("pipeId: ", pipeId)
    print("request.json: ", request.json)
    pipe = PM[int(pipeId)]
    pipe.step = 3  # labeling
    return jsonify({"status": "success"})


@app.route("/api/img/<path:imgURL>", methods=["GET"])
def getImg(imgURL):
    # File name should from the root of the server
    print("imgURL: ", imgURL)
    # filename = "static/Inf_results/img/20230516_northwest_corn_101B_sony_cropped_1120_0.jpeg"
    tmp = pathlib.Path(imgURL).resolve()
    if not tmp.exists():
        # it is a absolute path
        tmp = pathlib.Path("/" + imgURL).resolve()
        tmp = tmp.relative_to(os.getcwd())
    tmp = tmp.__str__()
    return send_file(tmp, mimetype="image/jpeg")


@app.route("/api/uploads/<path:URL>", methods=["POST"])
def uploadFile(URL):
    print("URL: ", URL)
    print("request.files: ", request.files)
    os.makedirs("static/" + URL, exist_ok=True)
    for file in request.files.getlist("file"):
        print("file: ", file)
        file.save("static/" + URL + file.filename)
    return jsonify({"status": "success"})


@app.route("/api/dashboard/widgets", methods=["GET"])
def dashboardWidget():
    return jsonify(
        {
            "SU": 45100,
            "storage": 18.5,
            "max_storage": 18.5 / 0.55,
            "jobs": 5,
            "jobs_running": 2,
            "datasets": 4,
            "datasets_running": 1,
            "models": 4,
            "models_running": 1,
        }
    )


@app.route("/api/dashboard/list", methods=["GET"])
def dashboardList():
    data = [
        {
            "pid": str(p.pipeID),
            "field": p.field_name(),
            "task": p.task_name(),
            "status": p.stage_name(),
            "step": str(p.step),
        }
        for p in PM
    ]
    # print("data: ", data)
    return jsonify(data)


@app.route("/api/pipeline/<pipeId>/vis/gallery/<page>", methods=["GET"])
def pipeGalleryData(pipeId, page):
    print("pipeId: ", pipeId)

    pipe = PM[int(pipeId)]
    infResult = pipe.result
    if __SORT_GALLERY_RESULT_BY:
        infResult = pipe.result.sorted_list(key=__SORT_GALLERY_RESULT_BY)

    start_idx = (int(page) - 1) * __GALLERY_CARDS_PER_PAGE
    end_idx = int(page) * __GALLERY_CARDS_PER_PAGE
    items: List[resultEntry] = infResult[start_idx:end_idx]
    ls = []
    ls = [
        {
            "imgURL": item.imgURL,
            "label": item.label,
            "prediction": item.prediction,
            "latency": item.latency,
        }
        for item in items
    ]
    return jsonify(ls)


@app.route("/api/pipeline/<pipeId>/vis/gallery/total", methods=["GET"])
def pipeGalleryTotalPage(pipeId):
    # return the total number of pages
    # l = 100
    l = PM[int(pipeId)].ds.len_pre()
    x = math.ceil(l / __GALLERY_CARDS_PER_PAGE)
    return jsonify(x)


@app.route("/api/pipeline/<pipeId>/inf/progress", methods=["GET"])
def pipeInfProgress(pipeId):
    print("pipeId: ", pipeId)
    pipe = PM[int(pipeId)]
    if pipe.inf_worker:
        if pipe.inf_worker.count == pipe.inf_worker.total:
            # check if the inference worker is done
            pipe.step = 7
            js_file_path = pipe.inf_worker.result_js_path
            print("js_file_path: ", js_file_path)
            pipe.result = InfResult(pipe.ds)
            pipe.result.load_local_result(js_file_path)
        return jsonify(
            {"progress": pipe.inf_worker.count, "total": pipe.inf_worker.total}
        )
    else:
        return jsonify({"progress": 0, "total": 0})


@app.route("/api/pipeline/<pipeId>/inf/models_avl", methods=["GET"])
def pipeInfModelsAvl(pipeId):
    print("pipeId: ", pipeId)
    models = fetch_model_avl()
    return jsonify({"models": models})


@app.route("/api/pipeline/<pipeId>/inf/ds_avl", methods=["GET"])
def pipeInfDSAvl(pipeId):
    print("pipeId: ", pipeId)
    # DM.fetch_avl_datasets()
    ds_ls = DM._datasets.keys()
    ds_ls = [str(ds) for ds in ds_ls]
    return jsonify({"datasets": ds_ls})


@app.route("/api/pipeline/<pipeId>/inf/upload_model", methods=["POST"])
def pipeInfUploadModel(pipeId):
    print("pipeId: ", pipeId)
    parse_uploaded_model("./static/uploads/tmp_uploaded_model/")
    return jsonify({"status": "success"})


if __name__ == "__main__":
    # flask backend deployed at port 8848, please set the same port in the frontend, in utils.ts
    # inference server deployed at port 8849 of inference node (either local or compute node, refer infWorker.py for more details)
    # exclude file watcher directories

    app.run(
        debug=True,
        port="8848",
        exclude_patterns=["tmp/*", "static/*", "*.txt", "*.log"],
    )  # type: ignore
