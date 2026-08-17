import requests
import json


def set_acl(user, token, system, path, data=False):
    url = f"https://icicleai.tapis.io/v3/systems/{system}"
    print(url)
    headers = {"X-Tapis-Token": token, "content-type": "application/json"}
    res = requests.get(url, data={}, headers=headers)
    print(res.json())
    user = res.json()["result"]["effectiveUserId"]
    print(user)
    path = path + "/"
    recurse = "NONE"
    indexes = [pos for pos, char in enumerate(path) if char == "/" and pos != 0]
    for x in indexes:
        print(x)
        print("setfacl  " + path[0:x])
        if data and x == indexes[-1]:
            recurse = "LOGICAL"
        url = (
            f"https://icicleai.tapis.io/v3/files/utils/linux/facl/{system}/{path[0:x]}"
        )
        headers = {"X-Tapis-Token": token, "content-type": "application/json"}
        data = {
            "operation": "ADD",
            "recursionMethod": recurse,
            "aclString": f"default:user:{user}:rwx,default:user:harvest:rwx,user:{user}:rwx,user:harvest:rwx",
        }
        # send request
        res = requests.post(url, data=json.dumps(data), headers=headers)
        print(str(res.text))
