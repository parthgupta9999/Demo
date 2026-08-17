from Dataset import Dataset
from inference_backend.load_model import HVModel


class TrainArgs:
    lr = 0.01
    echo = 10


class TrainWorker:
    def __init__(
        self, dataset: Dataset, hvmodel: HVModel, trainArgs: TrainArgs
    ) -> None:
        self.dataset = dataset
        self.trainArgs = trainArgs

    def run(self, data) -> None:
        pass

    def progress(self) -> float:
        return 0.75
