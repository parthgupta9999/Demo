import argparse
import os
import glob
import sys

sys.path.append("/home/kousha.2/projects/sai/end2end/app/job_scripts")
from spack_installer import *
from script_writer import *
from sbatch import *

# inputs:
# application - name of the executable to be run. This is *not* a package name.
#               For example, osu_latency is an executable installed by the
#               osu-micro-benchmarks package. It is assumed that the application
#               will be installed by spack. We may need to add the ability to
#               specify the ability to run apps not managed by spack
#
# packages - list of packages to be installed. Note, these names are spack
#            package names. So 'horovod' is invalid but 'py-horovod' is. It is
#            assumed that these packages could be dependencies of each other, so
#            the installer will try to discover dependencies between these
#            applications and form them into one "spec". This is important so
#            that we don't build stuff like py-horovod without properly
#            connecting it to a requested mpi implementation.
#
# workspace_dir - this is where spack be installed. This also contains a folder
#                 called custom_specs where ini files can be placed to specify
#                 how certain packages should be configured
#
# app_args - arguments to the application
#
# num_nodes - number of nodes to allocate for the job
#
# ppn - number of process to spawn on each node
#
# is_gpu - specifies if this job needs gpus. Essentially this adds
#          -G <ppn * num_nodes> to the sbatch command
#
# working_directory - the working directory of the spawned processes. In the
#                     current state of the script, it's best to specify a
#                     directory explicitly instead of defaulting to None.
#
# output - a tuple containing the following:
# working_directory - this is in case the script created a working directory for
#                     you
# output_file - this is where the console output of the job will be written to
#
# job_id - this is the slurm job id of the launched job

parser = argparse.ArgumentParser(
    "Install software through spack and launch a job through slurm"
)
parser.add_argument(
    "--application", dest="application", type=str, nargs=None, required=True
)
parser.add_argument("--packages", dest="packages", type=str, nargs="+", required=True)
parser.add_argument(
    "--workspace_dir", dest="workspace_dir", type=str, nargs=None, required=True
)
parser.add_argument("--app_args", dest="app_args", type=str, nargs="+", required=False)
parser.add_argument(
    "--num_nodes", dest="num_nodes", type=int, nargs=None, required=True
)
parser.add_argument("--ppn", dest="ppn", type=int, nargs=None, required=True)
parser.add_argument("--is_gpu", dest="is_gpu", type=str, nargs=None, required=False)
parser.add_argument(
    "--working_directory",
    dest="working_directory",
    type=str,
    nargs=None,
    required=False,
)
parsed_args = parser.parse_args()

f = open("test.txt", "w")
if parsed_args.is_gpu.lower == "true" or parsed_args.is_gpu.lower == "1":
    is_gpu = True
else:
    is_gpu = False
# increament a counter
installer = SaiInstaller(parsed_args.workspace_dir)
f.write("\nparsed packages\n")
f.write(str(parsed_args.packages))
install_locations, spack_env = installer.install(parsed_args.packages)
f.write("\nparsed packages\n")
f.write(str(parsed_args.packages))
f.close()
if install_locations == None:
    print("Failed to install packages; aborting job")
    exit(1)

if parsed_args.application != "python":
    application_full_path = None
    matches = glob.glob(
        spack_env + "/.spack-env/view/**/" + parsed_args.application, recursive=True
    )
    if len(matches) > 0:
        application_full_path = matches[0]

    if application_full_path == None:
        print(
            "Application",
            parsed_args.application,
            "not found under installed software prefixes",
            install_locations,
        )
        exit(1)
else:
    benchmark_script = glob.glob(
        spack_env + "/.spack-env/view/**/" + parsed_args.app_args[0], recursive=True
    )
    parsed_args.app_args[0] = benchmark_script
    application_full_path = parsed_args.application

sbatch_script, working_directory, output_file = create_script(
    application_full_path,
    parsed_args.app_args,
    install_locations,
    parsed_args.num_nodes,
    parsed_args.ppn,
    is_gpu,
    spack_env,
    parsed_args.workspace_dir,
    parsed_args.working_directory,
)
job_id = None
try:
    job_id = launch_job(sbatch_script, working_directory)
except Exception as ex:
    print("Failed to launch job")
    print(ex)

file_path = os.path.join(working_directory, "jobid.txt")
with open(file_path, "w") as f:
    f.write(str(job_id))

print(working_directory)
print(output_file)
print(job_id)
# return (working_directory, output_file, job_id)
