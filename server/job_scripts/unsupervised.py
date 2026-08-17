import argparse
import os
import random

parser = argparse.ArgumentParser(description="Unsupervised learning")
parser.add_argument("--data", metavar="DIR", required=True, help="path to dataset")
parser.add_argument("--job-id", metavar="JOBID", required=True, help="unique job id")
parser.add_argument(
    "--lr", type=float, default=1e-4, metavar="LR", help="learning rate"
)
parser.add_argument(
    "--bs",
    type=int,
    default=32,
    metavar="N",
    help="input batch size for training (default: 32)",
)
parser.add_argument(
    "--labels", type=int, default=25, metavar="N", help="(default: 100)"
)
parser.add_argument(
    "--epochs", type=int, default=50, metavar="E", help="(default: 100)"
)
parser.add_argument("--ssl", type=str, default="fixmatch", help="ssl algo")
parser.add_argument("--model", type=str, default="vit", help="base model")
parser.add_argument("--home", type=str, required=True, help="User Home")

args = parser.parse_args()


datadir = args.data
jobid = args.job_id

classes_path = args.home + "/" + str(jobid) + "/classes_" + str(jobid)
dataset_size = len(os.listdir(datadir))


num_labels = 25  # Selected dynamically
classes = []

classes_file = open(classes_path, "r")
for class_name in classes_file:
    classes.append(class_name.strip("\n"))

num_classes = len(classes)


print("Number of classes:", num_classes)
print("Classes names:", classes)


random_inds = random.sample(range(dataset_size), num_labels * num_classes * 10)

for_labeling = []

for_labeling_file = open(
    args.home + "/" + str(jobid) + "/for_labeling_" + str(jobid), "w"
)

for idx, filename in enumerate(os.listdir(datadir)):
    if idx in random_inds:
        for_labeling.append(filename)
        for_labeling_file.write(filename + "\n")

for_labeling_file.close()


num_labels_file = open(args.home + "/" + str(jobid) + "/num_labels_" + str(jobid), "w")
num_labels_file.write(str(num_labels) + "\n")
num_labels_file.close()
