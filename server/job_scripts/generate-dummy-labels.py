import os
import random
import argparse

parser = argparse.ArgumentParser(description="Dummy labeled")
parser.add_argument("--job-id", metavar="JOBID", required=True, help="unique job id")

args = parser.parse_args()
jobid = args.job_id

for_labeling_file = open("./jobs/" + str(jobid) + "/for_labeling_" + str(jobid), "r")
labeled = open("./jobs/" + str(jobid) + "/labeled_" + str(jobid), "w")

for idx, filename in enumerate(for_labeling_file):
    labeled.write(filename)
    labeled.write(str(random.randint(0, 3)) + "\n")
    if idx == 99:
        break

labeled.close()
