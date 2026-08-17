import requests


def TapisUpload(system, path, data, token):
    headers = {"X-Tapis-Token": token}
    url = f"https://icicleai.tapis.io/v3/files/ops/{system}/{path}"
    rdata = {"file": data}
    response = requests.post(url, files=rdata, headers=headers)
    print(response.content)


def TapisDownload(system, path, token, zipped=False, img=False):
    headers = {"X-Tapis-Token": token}
    url = f"https://icicleai.tapis.io/v3/files/content/{system}/{path}"
    params = {}
    if zipped:
        params["zip"] = "true"
    response = requests.get(url, headers=headers, params=params)
    if zipped or img:
        return response.content
    else:
        return response.content.decode("utf-8")