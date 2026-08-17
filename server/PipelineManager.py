from typing import Iterator
from Pipeline import Pipeline


class PipelineManager:
    def __init__(self) -> None:
        self._pipelines = {}
        self._idx = 0

    def __len__(self):
        return self._pipelines.__len__()

    def create_pipeline(self) -> Pipeline:
        self._pipelines.update({self._idx: Pipeline(self._idx)})
        self._idx += 1
        return self.get_pipeline(self._idx - 1)

    def del_pipeline(self, pipeID) -> None:
        self._pipelines.pop(pipeID)

    def get_pipeline(self, pipeID) -> Pipeline:
        return self._pipelines.get(pipeID)

    def __getitem__(self, PipeID) -> Pipeline:
        return self.get_pipeline(PipeID)

    def __iter__(self) -> Iterator[Pipeline]:
        return self._pipelines.values().__iter__()


if __name__ == "__main__":
    PM = PipelineManager()
    print(f"len(PM): {len(PM)}")
    PM.create_pipeline()
    print(f"len(PM): {len(PM)}")
    PM.create_pipeline()
    print(PM.get_pipeline(0))
    PM.create_pipeline()
    PM.del_pipeline(0)
    print(PM[1])
