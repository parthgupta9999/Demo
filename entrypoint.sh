#!/bin/bash
. /root/miniconda3/bin/activate
conda activate digag

cd /harvest/client
npm start &

cd /harvest/server
python3 flask_server.py 

