import os
import tempfile
import subprocess
import datetime
import re


def get_slurm():
    with open("/users/PZS0622/lieber31/ondemand/share/sCI4DDA/job_scripts/db") as db:
        for line in db:
            if os.getenv("USER") in line:
                return re.sub(r"\W+", "", line.replace(os.getenv("USER"), ""))
    return 0


def create_script(
    application,
    app_args,
    install_locations,
    num_nodes,
    ppn,
    is_gpu,
    env_dir,
    workspace_directory,
    working_directory=None,
    pipescript=None,
):
    if app_args == None:
        app_args = []
    # dirname, filename = os.path.split(os.path.abspath(__file__))
    dirname = "/home/harvest/harvest"
    application_base = os.path.basename(application)

    if not working_directory:
        working_directory = tempfile.mkdtemp(prefix="SAI_" + application_base + "_")

    if not os.path.exists(working_directory):
        os.mkdir(working_directory)

    total_proc = num_nodes * ppn
    time_prefix = datetime.datetime.now().strftime("%Y_%m_%d_%H_%M_%S")
    job_name = "{0}_{1}n_{2}ppn_{3}".format(
        application_base, num_nodes, ppn, time_prefix
    )
    output_file = os.path.join(working_directory, "{0}_%j.out".format(job_name))
    miniconda = "source /users/PAS2699/harvesttest/miniconda3/bin/activate"
    sbatch_script = """#!/bin/bash
#SBATCH -N {0}
#SBATCH --constraint="gpu"
#SBATCH --ntasks-per-node={1}
#SBATCH --gpus-per-node={1}
#SBATCH --job-name={3}
#SBATCH --cpus-per-task=16
#SBATCH --mem=192000mb
#SBATCH --output={4}
#SBATCH --account={5}
#SBATCH --partition=gpu
#SBATCH --clusters=ascend
#SBATCH --time=3:30:00

{conda}
conda activate harvest
{script}
""".format(
        num_nodes,
        ppn,
        working_directory,
        job_name,
        output_file,
        get_slurm(),
        ppn * num_nodes,
        conda=miniconda,
        script=pipescript,
    )

    return (sbatch_script, working_directory, output_file)
