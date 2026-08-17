class Fields:
    def __init__(self):
        self.fields = {}

    def get_field(self, field_name):
        return self.fields.get(field_name, None)
