class Pipeline:
    def __init__(self, digid):
        self.steps = []
        self.currentStep = -1
        self.sid = 0
        self.digid = digid
        self.jobdir = None
        self.args = None
        self.gpus = 1
        self.json = {}
        self.selected_steps = []
        self.prelabeled = False
        self.dataloc = None
        self.pre = None
        self.train = None
        self.numlabels = 0
        self.vis = None
        self.inf_worker = None
        self.result = None  # path to json
        self.ds = None
        self.step = -1
        self.geo = ""

    def current(self):
        return self.steps[self.currentStep].page(self.digid)

    #    return self.steps[self.currentStep].run(self.digid)

    def currentRun(self):
        return self.steps[self.currentStep].run(self.digid)

    #    return self.steps[self.currentStep].run(self.digid)
    # def next(self):
    #   self.currentStep += 1
    #   return  self.steps[self.currentStep].page(self.digid)
    #   return self.steps[self.currentStep].run(self.digid)

    def __str__(self):
        return str(
            {
                "steps": self.steps,
                "current": self.currentStep,
                "sid": self.sid,
                "self.digid": self.digid,
                "jobdir": self.jobdir,
                "args": self.args,
                "gpus": self.gpus,
            }
        )
