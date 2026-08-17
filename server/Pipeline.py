from InfResult import InfResult
from Dataset import Dataset
from InfWorker import InfWorker


class Pipeline:
    """
    Attributes:
    pipeID: The ID of the pipeline
    step: The current step of the pipeline. There are 0~7, 8 steps in total.
            pre sel 0
            pre ing 1
            tr sel 2
            tr lab 3
            tr ing 4
            inf sel 5
            inf ing 6
            inf, vis done 7
    """

    def __init__(self, pipeID) -> None:
        self.pipeID = pipeID
        self.step = 0
        self.ds: Dataset = None
        self.hvmodel = None
        self.inf_worker: InfWorker = None
        self.result: InfResult = None

    def next_step(self) -> None:
        self._step += 1
        if self._step > 7:
            self._step = 7

    def stage_name(self) -> str:
        step_name = [
            "Wait for Preprocessing Selection",
            "Preprocessing",
            "Wait for Training Selection",
            "Wait for Labeling",
            "Training",
            "Wait for Inference Selection",
            "Inferencing",
            "Complete",
        ]
        return step_name[self.step]

    def task_name(self) -> str:
        if self.ds is None:
            return "N/A"
        else:
            return self.ds.taskName

    def field_name(self) -> str:
        if self.ds is None:
            return "N/A"
        else:
            return self.ds.field
