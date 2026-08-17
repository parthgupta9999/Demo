import os
import sys
import pathlib
import json


DATASET_ROOT = "./static/uploads/dataset/"


class Dataset:
    def __init__(
        self, ds_name, raw_dir="raw/0", pre_dir="preprocessed/0", field="NorthWest_corn"
    ):
        # taskName="Growth Stage Detection"
        self._dir = pathlib.Path(raw_dir).__str__()
        self._pre_dir = pathlib.Path(pre_dir).__str__()
        self.raw_img_ls = []
        self.pre_img_ls = []
        # self.taskName = taskName
        self.field = field
        self.name = ds_name

    def save_conf(self):
        conf = {
            # "taskName": self.taskName,
            "field": self.field,
            "raw_dir": self._dir,
            "pre_dir": self._pre_dir,
        }
        with open(DATASET_ROOT + "/ds_meta/" + self.name + ".json", "w") as f:
            json.dump(conf, f)

    def load_conf(self):
        with open(DATASET_ROOT + "/ds_meta/" + self.name + ".json", "r") as f:
            conf = json.load(f)
            # self.taskName = conf["taskName"]
            self.field = conf["field"]
            self._dir = conf["raw_dir"]
            self._pre_dir = conf["pre_dir"]

    @property
    def dir(self):
        """image directory"""
        return self._dir

    @property
    def pre_dir(self):
        """preprocessed image directory"""
        return self._pre_dir

    def reindex_raw(self):
        # used to update the image list, for frontend to show. Not used in inference
        self.raw_img_ls = os.listdir(DATASET_ROOT + self._dir)
        self.raw_img_ls = [self._dir + "/" + img for img in self.raw_img_ls]

    def reindex_pre(self):
        self.pre_img_ls = os.listdir(DATASET_ROOT + self._pre_dir)
        self.pre_img_ls = [self._pre_dir + "/" + img for img in self.pre_img_ls]

    def len_raw(self):
        return len(self.raw_img_ls)

    def len_pre(self):
        return len(self.pre_img_ls)


if __name__ == "__main__":
    ds = Dataset("6_10_2024_NorthWest_corn_preprocessed", "raw/0", "preprocessed/0")

    # ds.reindex_raw()
    # print(ds.len_raw())
    # print(ds.raw_img_ls)
