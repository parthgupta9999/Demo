from Dataset import Dataset
import pathlib

DATASET_ROOT = "./static/uploads/dataset/"


class DatasetManager:
    def __init__(self) -> None:
        self._datasets = {}

    def __len__(self):
        return self._datasets.__len__()

    def fetch_avl_datasets(self):
        # NOTE reindex datasets when needed
        dir = pathlib.Path(DATASET_ROOT) / "ds_meta"
        for file in dir.iterdir():
            if file.suffix == ".json":
                ds_name = file.stem
                self._datasets.update({ds_name: Dataset(ds_name, "", "", "")})
                self.get_dataset(ds_name).load_conf()

    def create_dataset(self, ds_name: str, raw_dir, pre_dir, field_name) -> Dataset:
        self._datasets.update({ds_name: Dataset(ds_name, raw_dir, pre_dir, field_name)})
        self.get_dataset(ds_name).save_conf()
        self.get_dataset(ds_name).reindex_raw()
        self.get_dataset(ds_name).reindex_pre()
        return self.get_dataset(ds_name)

    def del_dataset(self, ds_name) -> None:
        # TODO delete the dataset from the disk if needed
        self._datasets.pop(ds_name)

    def get_dataset(self, ds_name: str) -> Dataset:
        return self._datasets.get(ds_name)

    def __getitem__(self, ds_name) -> Dataset:
        return self.get_dataset(ds_name)


if __name__ == "__main__":
    DM = DatasetManager()
    DM.fetch_avl_datasets()
    ds_ls = DM._datasets.keys()
    print(ds_ls)
