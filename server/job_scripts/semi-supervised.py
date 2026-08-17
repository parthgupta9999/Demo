import argparse
import os

parser = argparse.ArgumentParser(description="Semi-supervised learning")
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
labled_path = args.home + "/" + str(jobid) + "/labeled_" + str(jobid)
dataset_size = len(os.listdir(datadir))

num_labels = 25  # Selected dynamically
classes = []

classes_file = open(classes_path, "r")
for class_name in classes_file:
    classes.append(class_name.strip("\n"))

num_classes = len(classes)

# print("Number of classes:",num_classes)
# print("Classes names:",classes)


labeled_file = open(labled_path, "r")
count = 0
for item in labeled_file:
    count += 1

print("Received %i labeled images" % (count // 2))


model_file = open(args.home + "/" + str(jobid) + "/model_" + str(jobid) + ".pth", "w+")
model_file.write("Dummy model" + "\n")
model_file.close()
