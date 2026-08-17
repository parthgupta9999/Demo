import random
import re
from Dataset import Dataset
from collections import namedtuple
import json


resultEntry = namedtuple(
    "resultEntry", ["imgURL", "prediction", "label", "latency", "confidence"]
)


class InfResult:
    def __init__(self, ds: Dataset) -> None:
        self.pre_img_ls = ds.pre_img_ls
        self.result = {}

    def load_local_result(self, file_path):
        with open(file_path, "r") as f:
            tmp_ls = json.load(f)
        self.result = {x["imgURL"]: resultEntry(**x) for x in tmp_ls}

    def save_local_result(self, file_path):
        with open(file_path, "w") as f:
            json.dump([x._asdict() for x in self.result.values()], f)

    def __getitem__(self, idx):
        # idx could be imgURL or index in dataset
        if isinstance(idx, str):
            return self.result[idx]
        else:
            key = self.pre_img_ls[idx]
            if isinstance(idx, slice):
                return [self.result[k] for k in key]
            else:
                return self.result[key]

    def __setitem__(self, idx, value: resultEntry):
        # idx could be imgURL or index in dataset
        if isinstance(idx, str):
            # imgURL as idx
            self.result[idx] = value
        else:
            key = self.pre_img_ls[idx]
            # numeric idx of dataset
            self.result.update({key: value})

    def sorted_list(self, key="prediction"):
        # return a list of resultEntry sorted by key
        return sorted(self.result.values(), key=lambda x: getattr(x, key))


def __random_result(ds: Dataset):
    import random
    import time

    result = InfResult(ds)
    for i in range(ds.len_pre()):
        pre = random.randint(0, 25)
        result[i] = resultEntry(
            imgURL=ds.pre_img_ls[i],
            prediction=pre,
            label=ds.prediction_to_label(pre),
            latency=random.uniform(0.1, 0.5),
            confidence=random.uniform(0.5, 0.9),
        )
    return result
