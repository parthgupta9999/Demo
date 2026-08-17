#!/bin/bash

if [ $1 = "prod" ]; then
    docker build -f Dockerfile  -t icicleharvest/harvest:latest .
    docker push icicleharvest/harvest:latest
elif [$1 = "dev"]; then
    docker build -f dev.Dockerfile  -t icicleharvest/harvest:dev .
    docker push icicleharvest/harvest:dev
else
    echo "please select prod or dev ie ./build.sh prod"
fi
