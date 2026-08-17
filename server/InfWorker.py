import subprocess
from job_scripts.script_writer import *
import concurrent.futures
from os.path import exists
from math import e
import os
import sys
from time import sleep
import pathlib
import pickle

from regex import F
import requests
import InfResult
from Dataset import Dataset
import concurrent
import logging
import json
import pathlib
import toml
import shutil
from db import *

userhome = os.getenv("HOME") + "/harvest/"
if not os.path.exists(userhome):
    os.mkdir(userhome)


logger = logging.getLogger("hv_server_logger")
logger.setLevel(logging.INFO)
formatter = logging.Formatter("%(asctime)s - %(name)s - %(levelname)s - %(message)s")
file_handler = logging.FileHandler(userhome + "hv_inf.log")
file_handler.setFormatter(formatter)
file_handler.setLevel(logging.INFO)
stream_handler = logging.StreamHandler(sys.stdout)
stream_handler.setFormatter(formatter)
stream_handler.setLevel(logging.INFO)
logger.addHandler(file_handler)
logger.addHandler(stream_handler)


__CLOUD_INF__ = True
# base = 'http://127.0.0.1:8849/'


__MODELS_META_PATH__ = userhome + "models"
__MODELS_TRT_PATH__ = userhome + "trt_models"
__MODELS_CONVERT_PATH__ = userhome + "models_convert"


def parse_uploaded_model(config_path: str) -> None:
    p = pathlib.Path(config_path)
    if not p.is_relative_to(__MODELS_META_PATH__):
        if not os.path.exists(__MODELS_META_PATH__):
            os.mkdir(__MODELS_META_PATH__)
        shutil.copy(config_path, __MODELS_META_PATH__ + "/")
        config_path = __MODELS_META_PATH__ + "/" + p.name
        p = pathlib.Path(config_path)

    with open(config_path, "r") as f:
        conf = json.load(f)
        if "convert_status" not in conf:
            # first parsed model
            logger.info(
                f"Model {p.stem} is not converted yet, saving it for conversion"
            )

            conf["convert_status"] = "pending"
            weight_path = conf["model_save_path"]
            if not os.path.exists(__MODELS_CONVERT_PATH__):
                os.makedirs(__MODELS_CONVERT_PATH__)
            shutil.copy(weight_path, __MODELS_CONVERT_PATH__ + "/")
            json.dump(conf, open(p, "w"))


class InfWorker:
    # inference server deployed at port 8849 of inference node (either local or compute node, refer infWorker.py for more details)

    def __init__(self, config: dict, sbatchinf={}) -> None:
        self.total = len(os.listdir(config["dataset_dir"]))
        self.count = 0
        self.config = config
        self.inf_client = None
        self.result_js_path = None
        self.sbatchinfo = sbatchinf

    def inference_worker(self, config: dict, sbatchinfo):
        # print("Inference worker started with config: ", config)
        if __CLOUD_INF__:
            logger.info("Starting inference worker")
            from pathlib import Path

            path = Path(__file__)
            har_loc = str(path.parent.parent.absolute())
            print(config["dataset_dir"])
            print(har_loc)
            cmd = "sbatch -o {0}/%j-ML.txt -A {3} {1}/inf_server/inf_sbatch.sh {1} {0} {2} ".format(
                sbatchinfo["out"], har_loc, config["dataset_dir"], get_slurm()
            )
            # TODO the get_slurm() function return 0 for me.
            # cmd = "sbatch -A Fixme -o {0}/%j-ML.txt {1}/inf_server/inf_sbatch.sh {1} {0} {2} ".format(sbatchinfo['out'], har_loc, config['dataset_dir'])

            logger.info(f"cmd: {cmd}")

            hostfile = "{0}/hostfile.txt".format(sbatchinfo["out"])
            logger.info(f"Hostfile: {hostfile}")

            if os.path.exists(hostfile):
                os.remove(hostfile)

            slurm_job_id = int(
                subprocess.run(cmd, shell=True, capture_output=True)
                .stdout.decode("utf-8")
                .replace("Submitted batch job ", "")
            )

            logger.info(f"slurm job id: {slurm_job_id}")

            while not os.path.exists(hostfile):
                sleep(3)
                logger.info("Waiting for hostfile")

            with open(hostfile, "r") as f:
                node_name = f.readline().strip()

            logger.info("Get node: " + node_name)

            # server = SSHTunnelForwarder(
            #     node_name,
            #     remote_bind_address=('127.0.0.1', 8849),
            #     local_bind_address=('127.0.0.1', 8849)
            # )
            # logger.info('hi')
            # for attempt in range(20):
            #     try:
            #         sleep(1)
            #         server.start()
            #         break
            #     except Exception as e:
            #         # BUG? IT WILL NOT RETRY IF CONNECTION FAILS
            #         logger.info(f"Failed: {e}")
            #         logger.info("retry connecting to inference node")
            # logger.info("Connected to inference node")

        base = "http://" + node_name + ":8849/"
        config["out"] = sbatchinfo["out"]
        logger.info("Issuing request to start inference")
        _ = 0
        while True:
            try:
                _ += 1
                sleep(3)
                ret = requests.post(base + "inf_api/submit", json=config)
                break
            except Exception as e:
                logger.info(f"Failed to submit request to start inference: {e}")
                logger.info(f"Retrying to connect to inference node, {_} attempt")
        logger.info("Response: " + str(ret.json()))

        print("Issued request to start inference")
        while self.count < self.total:
            self.count = requests.get(base + "inf_api/get_progress").json()["count"]
            sleep(0.3)
            print("Inference worker: ", self.count)
        print("Inference worker ended")

        ret = requests.get(base + "inf_api/get_result_path")
        print(ret.json()["path"])
        self.result_js_path = ret.json()["path"]
        # set_step(sbatchinfo["id"],7)  # inference done
        # pipe.result = self.result_js_path
        os.system(f"scancel {slurm_job_id}")
        print("slurm job cancelled")
        print(
            f"Copying results.json from {userhome + 'result.json'} to {sbatchinfo['out']}/"
        )
        # TODO make it write directly here maybe instead of copying
        shutil.copy(userhome + "result.json", sbatchinfo["out"] + "/")
        set_step(self.sbatchinfo["id"], 10)

    def init(self) -> None:
        self.thread_pool = concurrent.futures.ThreadPoolExecutor(max_workers=1)

    def run(self) -> None:
        self.future = self.thread_pool.submit(
            self.inference_worker, self.config, self.sbatchinfo
        )

    def end(self) -> None:
        self.future.result()
        self.thread_pool.shutdown()


def load():
    if exists(userhome + "pipelines.pickle"):
        with open(userhome + "pipelines.pickle", "rb") as handle:
            pipelines = pickle.load(handle)
    else:
        pipelines = []
    return pipelines


def save(pipelines):
    with open(userhome + "pipelines.pickle", "wb") as handle:
        pickle.dump(pipelines, handle, protocol=pickle.HIGHEST_PROTOCOL)


def get_pipeline(digid):
    pipelines = load()
    for pipeline in pipelines:
        if pipeline.digid == digid:
            return pipeline
    return None


if __name__ == "__main__":
    l = fetch_model_avl()
    print(l)
    parse_uploaded_model(
        "/users/PAS2312/chen9891/harvest/classification_northwest_corn_model.json"
    )

    l = fetch_model_avl()
    print(l)
