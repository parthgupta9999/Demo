After create all other files other than .sif

run this on Terminal on same address

- apptainer build harvest-shapefile.sif(Name of file you want.sif) Custom-shapefile.def(.def file you have created)


---------------------------------------------------

for Postit - 

it will be POST
use this url -  https://icicleai.tapis.io/v3/files/postits/pitzer-tapis//<address of .sif on OSC >  , for example - https://icicleai.tapis.io/v3/files/postits/pitzer-tapis///fs/ess/PAS2699/haeparth/Custom-Docker/Custom-shapefile-generator.sif

body will have json -   

{
  "allowedUses": -1,
  "validSeconds": 2147483647
}


Headers will have 

X-Tapis-Token - token from tapis
Content-Type - application/json