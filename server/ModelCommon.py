import inference_backend


class ModelCommon:
    def __init__(self, model):
        self.models = {"NorthWest_corn": "model/NorthWest_corn"}

    def get_model(self, model_name):
        # return self.models.get(model_name, None)
        hvmodel = inference_backend.load_model.load_model(
            "model/NorthWest_corn", "pytorch"
        )
        return hvmodel
