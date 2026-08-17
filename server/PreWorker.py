from Dataset import Dataset


class PreWorker:
    def __init__(self, dataset: Dataset, preprocess: str = None) -> None:
        self.dataset = dataset

    def run(self, data) -> None:
        pass

    def progress(self) -> float:
        return 0.75
