import threading
import queue
import subprocess
import os
import time


class JobScheduler:
    class Job:
        def __init__(self, job_id, kwargs):
            self.job_id = job_id
            self.kwargs = kwargs

    def __init__(self):
        self.next_job_id = 0
        self.queue = queue.Queue()
        self.queue_mutex = threading.Lock()
        self.job_queued = threading.Event()
        self.job_finished = threading.Event()
        self.current_job = None
        self.thread = threading.Thread(target=self.thread_main, name="job_scheduler")
        self.thread.start()

    def submit(self, kwargs):
        with self.queue_mutex:
            job_id = self.next_job_id
            self.next_job_id += 1
            self.queue.put(self.Job(job_id, kwargs))
            self.job_queued.set()

        return job_id

    def get_status(self, job_id):
        with self.queue_mutex:
            if current_job == job_id:
                return "INSTALLING"

            if job_id in list(self.queue):
                return "WAITING"

            # TODO: this exec_list does not exist; find a way to get the Slurm
            # job id after spack installation and then track the slurm job using
            # a list like this
            if job_id in self.exec_list:
                return "EXECUTING"

        return "DOES_NOT_EXIST"

    def wait(self):
        return self.job_finished.wait()

    def thread_main(self):
        while True:
            self.queue_mutex.acquire()

            # wait if no jobs are available
            if self.queue.empty():
                self.queue_mutex.release()
                self.job_queued.wait()
                self.job_queued.clear()
                self.queue_mutex.acquire()

            # grab job and unlock mutex
            job = self.queue.get()
            self.current_job = job.job_id
            self.queue_mutex.release()
            print("proceed job_scheduler for a job")

            cmdline = [
                "python",
                "./job_scripts/job_launcher.py",
                "--application",
                job.kwargs["application"],
                "--workspace_dir",
                job.kwargs["workspace_dir"],
                "--num_nodes",
                str(job.kwargs["num_nodes"]),
                "--ppn",
                str(job.kwargs["ppn"]),
                "--is_gpu",
                str(job.kwargs["is_gpu"]),
            ]

            cmdline.append("--packages")
            for p in job.kwargs["packages"]:
                cmdline.append(p)

            if "app_args" in job.kwargs:
                if job.kwargs["app_args"] != None and len(job.kwargs["app_args"]) > 0:
                    cmdline.append("--app_args")
                    for a in job.kwargs["app_args"]:
                        cmdline.append(a)
            if "working_directory" in job.kwargs:
                if job.kwargs["working_directory"] != None:
                    cmdline.append("--working_directory")
                    cmdline.append(job.kwargs["working_directory"])
            print(cmdline)
            completed_proc = subprocess.run(cmdline, capture_output=True)

            if completed_proc.returncode != 0:
                raise RuntimeError(
                    "Job launcher returned '{}':\n{}".format(
                        completed_proc.returncode, completed_proc.stderr.decode("utf-8")
                    )
                )

            # show the full output
            # print(completed_proc.stdout.decode('utf-8'))
            output = completed_proc.stdout.decode("utf-8").split("\n")[-4:]

            with self.queue_mutex:
                current_job = None

            # print(output[0], output[1], output[2])
            self.job_finished.set()
            # return (output[0], output[1], int(output[2]))


# EXAMPLE
scheduler = JobScheduler()
# kwargs = {
#        'application': 'osu_latency',
#        'packages': ['osu-micro-benchmarks', 'mvapich2'],
#        'workspace_dir': os.path.join(os.environ['HOME'], 'inam_spack'),
#        'app_args': [],
#        'num_nodes': 1,
#        'ppn': 2,
#        'is_gpu': False,
#        'working_directory': os.path.join(os.environ['HOME'], 'sai_test')
#        }
# kwargs = {
#         'application': 'python',
#         'packages': ['py-horovod', 'py-torch', 'mvapich2', 'cuda'],
#         'workspace_dir': os.path.join(os.environ['HOME'], 'inam_spack'),
#         'app_args': ['pytorch_synthetic_benchmark.py', ' --model inception3 --batch_size 8 --variable_update horovod --num_batches 100 ' ],
#         'num_nodes': 4,
#         'ppn': 1,
#         'is_gpu': False,
#         'working_directory': os.path.join(os.environ['HOME'], 'sai_test')
#         }
# start = time.perf_counter()
# scheduler.submit(kwargs)
# print('Job scheudler module is ready')
# scheduler.wait()
# s_elapsed = time.perf_counter() - start
# print(str(s_elapsed))
