FROM rockylinux:8
WORKDIR /harvest
EXPOSE 11111
EXPOSE 3000

ENV PATH="/root/miniconda3/bin:${PATH}"
ARG PATH="/root/miniconda3/bin:${PATH}"

COPY harvest.yml /harvest/requirements.yml
COPY entrypoint.sh /harvest/entrypoint.sh
COPY server /harvest/server
COPY client /harvest/client
COPY client/.env /harvest/client/.env
COPY downloadStream.js /harvest/downloadStream.js 


RUN dnf install epel-release -y
RUN dnf config-manager --set-enabled powertools
RUN dnf clean all
RUN dnf update -y
RUN dnf install -y wget python3-devel
RUN dnf install -y --nobest opencv opencv-devel
RUN dnf module install -y nodejs:18/common 
RUN dnf group install -y "Development Tools"

RUN MINICONDA_URL="https://repo.anaconda.com/miniconda/Miniconda3-latest-Linux-x86_64.sh" && \
    wget $MINICONDA_URL -O /harvest/miniconda.sh && \
    mkdir -p /root/.conda && \
    echo a &&\
    bash miniconda.sh -b -p /root/miniconda3 && \
    rm -f /harvest/miniconda.sh

RUN conda --version
RUN conda tos accept
RUN conda env create --name digag -f /harvest/requirements.yml
RUN conda init

RUN chmod -R 777 .
RUN cd /harvest/client && npm install 
#&& npm install --save-exact @babel/runtime@7.0.0-beta.55 && npm install rxjs@7.8.2

#Change file to get around stream saver error
RUN ls  /harvest/client/node_modules/@tapis/tapisui-api/dist/ && mv /harvest/downloadStream.js /harvest/client/node_modules/@tapis/tapisui-api/dist/files/downloadStream.js 

#Change all occurences of dev servers to live servers
RUN find  . -type f -print0 | xargs -0 sed -i 's/localhost:5173/harvest.pods.icicleai.tapis.io/g'
RUN find  . -type f -print0 | xargs -0 sed -i 's/localhost:11111/harvest-back.pods.icicleai.tapis.io/g'
RUN find  . -type f -print0 | xargs -0 sed -i 's/127.0.0.1:11111/harvest-back.pods.icicleai.tapis.io/g'
RUN find  . -type f -print0 | xargs -0 sed -i 's/\["tapis-token"\]\["access_token"\]/\["X-Tapis-Token"\]/g'
RUN find  . -type f -print0 | xargs -0 sed -i 's/\["tapis-token"\]\["access_token"\]/\["X-Tapis-Token"\]/g'
RUN find  . -path ./client/node_modules -prune -o -type f -print0 | xargs -0 sed -i 's/\["tapis-token"\]?\.\["access_token"\]/\["X-Tapis-Token"\]/g'


#Change dev DB to live


RUN cd /harvest/client && npm run build

ENTRYPOINT ["/harvest/entrypoint.sh"]
