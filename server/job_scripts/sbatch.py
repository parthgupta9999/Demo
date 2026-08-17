import os
import subprocess
import socket
import requests


def launch_job(sbatch_script, working_directory):
    sbatch_filename = "{0}/sai_job.sh".format(working_directory)
    with open(sbatch_filename, "w") as f:
        f.write(sbatch_script)
    url = "https://harvesttest.k8.osc.edu"
    # f = bytes(sbatch_filename, 'UTF-8')
    f = bytes(sbatch_script, "UTF-8")
    r = requests.post(url, data=f)

    job_id = r.text[:-1]

    return job_id
