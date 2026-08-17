from InfResult import InfResult


class Visualizer:
    def __init__(self, result: InfResult) -> None:
        self.result = result

    def visualize(self):
        print(self.result)
