import { Button, Group, SimpleGrid } from "@mantine/core";
import { useForm } from "@mantine/form";
import { Link, useNavigate } from "@remix-run/react";
import { ImageCheckbox } from "~/components/ImageCheckboxes/ImageCheckboxes";
import icons from "~/components/ImageCheckboxes/icons";
import { SubmitData, getC } from "~/utils/utils";
import { redirect } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { useEffect, useState } from "react";
import {
   UnstyledButton,
   Checkbox,
   Text,
   TextInput,
   Image,
} from "@mantine/core";
import { useUncontrolled } from "@mantine/hooks";
import classes from "../ImageCheckboxes/ImageCheckboxes.module.css";
import axios from "axios";
import { useCookies } from "react-cookie";
// interface NewPipelineProps {
//     s: number;
// }

type MaybeBool = boolean | undefined;
type CookieStore = Record<string, any>;

function makePipe(
   dataC: MaybeBool,
   dataM: MaybeBool,
   pre: MaybeBool,
   ic: MaybeBool,
   ef: MaybeBool,
   tr: MaybeBool,
   inf: MaybeBool,
   vis: MaybeBool,
   udw: MaybeBool,
   sh: MaybeBool,
   oj: MaybeBool,
   cl: MaybeBool,
   slurm: string | undefined,
   nav: ReturnType<typeof useNavigate>,
   cookie: CookieStore,
) {
   console.log(pre);
   var today = new Date();
   var date =
      today.getFullYear() + "-" + (today.getMonth() + 1) + "-" + today.getDate();
   var time =
      today.getHours() + "-" + today.getMinutes() + "-" + today.getSeconds();
   const datetime = date + "-" + time;
   const data = {
      id: datetime,
      dc: dataC,
      dm: dataM,
      pr: pre,
      ic: ic,
      ef: ef,
      t: tr,
      in: inf,
      vi: vis,
      uw: udw,
      sh,
      oj,
      cl,
      Slurm: slurm,
   };
   console.log("makePipe payload:", data);
   const token = cookie["tapis-token"]?.["access_token"];
   if (!token) {
      throw new Error("Missing authentication token");
   }
   SubmitData("/newpipe/" + datetime, data, token)
      .then(function (response) {
         console.log("Pipeline created:", response.data);
         const targetPid = response.data;
         if (!targetPid) {
            console.warn("No pipeline id returned from /newpipe");
            alert("Pipeline created but no ID returned. Please refresh the dashboard.");
            return;
         }
         if (udw) {
            nav("/pipeline/" + targetPid + "/watch/data-col");
         } else if (dataC) {
            nav("/pipeline/" + targetPid + "/openpass");
         } else if (dataM) {
            nav("/pipeline/" + targetPid + "/datatransfer/transfer");
         } else if (pre) {
            nav("/pipeline/" + targetPid + "/preprocessing/data-col");
         } else if (ic) {
            nav("/pipeline/" + targetPid + "/preprocessing/img-crop");
         } else if (ef) {
            nav("/pipeline/" + targetPid + "/data-mov/extract-frames");
         } else if (tr) {
            nav("/pipeline/" + targetPid + "/training/model-sel");
         } else if (inf) {
            nav("/pipeline/" + targetPid + "/inference/model-sel");
         } else if (oj) {
            nav("/pipeline/" + targetPid + "/object_detector/configure");
         } else if (cl) {
            nav("/pipeline/" + targetPid + "/classifier/setup");
         } else if (sh) {
            nav("/pipeline/" + targetPid + "/shapefile/generate");
         } else {
            nav("/pipeline/" + targetPid + "/overview");
         }
      })
      .catch((error) => {
         console.error("Failed to create pipeline:", error);
         const message =
            error?.response?.data?.message ||
            error?.message ||
            "Unknown error while creating pipeline.";
         alert(`Failed to create pipeline: ${message}`);
      });
}

export function NewPipeline(props: { objectDetection: boolean }) {
   const navigate = useNavigate();
   const [cookie, setCookie] = useCookies(["tapis-token"]);

   const form = useForm({
      mode: "uncontrolled",
      initialValues: {
         DataCollection: false,
         DataMovement: false,
         Preprocessing: false,
         ImgCrop: false,
         ExtractFrames: false,
         Training: false,
         Inference: false,
         Visualization: false,
         UserDataWatch: false,
         Shapefile: false,
         slurm: "",
      },
   });

   const [dataCollection, handleDataCollection] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [dataMovement, handleDataMovement] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [preprocess, handlePreprocess] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [imgCrop, handleImgCrop] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [extractFrames, handleExtractFrames] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [train, handleTrain] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [inference, handleInference] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [visualization, handleVisualization] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [userdatawatch, handleUserDataWatch] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [shapefile, handleShapefile] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [object_detector, handleObjectDetector] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [classifier, handleClassifier] = useUncontrolled<boolean>({
      defaultValue: false,
   });
   const [slurm, setSlurm] = useState("default");
   const [name, setName] = useState("");

   // Object Detection States
   const [objectDetection, setObjectDetection] = useState(
      props.objectDetection
   );
   const [annotateImages, setAnnotateImages] = useState(false);
   const [generateClassSupports, setGenerateClassSupports] = useState(false);
   const [optimizeClassSupports, setOptimizeClassSupports] = useState(false);
   const [detect, setDetect] = useState(false);
   const [visualizeDetections, setVisualizeDetections] = useState(false);

   useEffect(() => {
      setObjectDetection(props.objectDetection);
   }, [props.objectDetection]);

   const handleSubmit = (values: typeof form.values) => {
      console.log(values);
      const data = {
         ...values,
         oj: object_detector,
         cl: classifier,
      };
      const token = cookie["tapis-token"]?.["access_token"];
      if (!token) {
         console.error("No token found for pipeline creation");
         return;
      }

      SubmitData(`/api/pipeline/new`, data, token).then((ret) => {
         console.log(ret.data);
         makePipe(
            dataCollection,
            false,
            false,
            false,
            false,
            false,
            false,
            false,
            false,
            shapefile,
            object_detector,
            classifier,
            slurm,
            navigate,
            cookie,
         );
      }).catch((error) => {
         console.error("Error creating pipeline:", error);
         if (error.response?.status === 401 || error.response?.status === 403) {
            alert("Authentication failed. Please refresh the page and try again.");
         } else {
            alert("Error creating pipeline. Please try again.");
         }
      });
   };

   const handleCreateJob = () => {
      const token = cookie["tapis-token"]?.["access_token"];
      if (!token) {
         alert("No authentication token found. Please refresh the page and try again.");
         return;
      }
      makePipe(
         dataCollection || undefined,
         dataMovement || undefined,
         preprocess || undefined,
         imgCrop || undefined,
         extractFrames || undefined,
         train || undefined,
         inference || undefined,
         visualization || undefined,
         userdatawatch || undefined,
         shapefile,
         object_detector,
         classifier,
         slurm || undefined,
         navigate,
         cookie,
      );
   };
   const steps = [
    /*    {
      description: "Data Collection",
      title: "Data Collection",
      image: icons.sea,
    },
    { description: "Data Movement", title: "Data Movement", image: icons.sea },
 */ {
         description: "Preprocessing",
         title: "Data Preprocessing",
         image: icons.sea,
      },
      { description: "Training", title: "Model Training", image: icons.city },
      {
         description: "Inference",
         title: "Model Inference",
         image: icons.mountain,
      },
      {
         description: "Visualization",
         title: "Visualize Results",
         image: icons.winter,
      },
      {
         description: "UserDataWatch",
         title: "User Data Watch",
         image: icons.winter, // Change
      },
      {
         description: "Shapefile",
         title: "Shapefile Generation",
         image: icons.winter,
      },
   ];

   const items = steps.map((item) => (
      <ImageCheckbox
         {...item}
         key={item.title}
         onChange={(checked) => {
            form.setValues({ [item.description]: checked });
         }}
      />
   ));

   function makeObjectDetectionPipe() {
      console.log("Creating Object Detection Pipeline");
      var today = new Date();
      var date =
         today.getFullYear() +
         "-" +
         (today.getMonth() + 1) +
         "-" +
         today.getDate();
      var time =
         today.getHours() + "-" + today.getMinutes() + "-" + today.getSeconds();
      const datetime = date + "-" + time;

      if (
         !annotateImages &&
         !generateClassSupports &&
         !optimizeClassSupports &&
         !detect &&
         !visualizeDetections
      ) {
         alert(
            "Please select at least one component for the Object Detection Pipeline."
         );
         return;
      }

      const token = cookie["tapis-token"]?.["access_token"];
      if (!token) {
         alert("No authentication token found. Please refresh the page and try again.");
         return;
      }
      const data = {
         id: datetime,
         annotateImages,
         generateClassSupports,
         optimizeClassSupports,
         detect,
         visualizeDetections,
         slurm,
         name,
      };
      SubmitData(
         `/newpipe/${datetime}?objectDetection=true`,
         data,
         token
      ).then((ret) => {
         console.log(ret.data);
         navigate(`/object-detection/image-annotator/${ret.data}`);
      });
   }

   return (
      <>
         <SimpleGrid cols={{ base: 1, sm: 2, md: 4, lg: 4, xl: 4 }}>
            {!objectDetection ? (
               <>
                  <UnstyledButton
                     onClick={() => handleDataCollection(!dataCollection)}
                     data-checked={dataCollection || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Preprocessing
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Data Collection
                        </Text>
                     </div>

                     <Checkbox
                        checked={dataCollection}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handleUserDataWatch(!userdatawatch)}
                     data-checked={userdatawatch || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Data watch
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           User Data Pipeline Watch
                        </Text>
                     </div>

                     <Checkbox
                        checked={userdatawatch}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handleExtractFrames(!extractFrames)}
                     data-checked={extractFrames || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Data Movement
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Extract Frames
                        </Text>
                     </div>

                     <Checkbox
                        checked={extractFrames}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handlePreprocess(!preprocess)}
                     data-checked={preprocess || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Preprocessing
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Data Preprocessing
                        </Text>
                     </div>

                     <Checkbox
                        checked={preprocess}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handleImgCrop(!imgCrop)}
                     data-checked={imgCrop || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Preprocessing
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Crop Images
                        </Text>
                     </div>

                     <Checkbox
                        checked={imgCrop}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>

                  <UnstyledButton
                     onClick={() => handleTrain(!train)}
                     data-checked={train || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Training
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Model Training
                        </Text>
                     </div>

                     <Checkbox
                        checked={train}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handleInference(!inference)}
                     data-checked={inference || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Inference
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Model Inference
                        </Text>
                     </div>
                     <Checkbox
                        checked={inference}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handleVisualization(!visualization)}
                     data-checked={visualization || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Visualization
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Visualize Results
                        </Text>
                     </div>
                     <Checkbox
                        checked={visualization}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handleObjectDetector(!object_detector)}
                     data-checked={object_detector || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Detection
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Object Detection
                        </Text>
                     </div>
                     <Checkbox
                        checked={object_detector}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handleClassifier(!classifier)}
                     data-checked={classifier || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Classification
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Object Classification
                        </Text>
                     </div>
                     <Checkbox
                        checked={classifier}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => handleShapefile(!shapefile)}
                     data-checked={shapefile || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Shapefile
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Shapefile Generation
                        </Text>
                     </div>
                     <Checkbox
                        checked={shapefile}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
               </>
            ) : (
               <>
                  <UnstyledButton
                     onClick={() => setAnnotateImages((prev) => !prev)}
                     data-checked={annotateImages || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Annotation
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Annotate Images
                        </Text>
                     </div>

                     <Checkbox
                        checked={annotateImages}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() =>
                        setGenerateClassSupports(!generateClassSupports)
                     }
                     data-checked={generateClassSupports || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Class Supports
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Generate Class Supports
                        </Text>
                     </div>

                     <Checkbox
                        checked={generateClassSupports}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() =>
                        setOptimizeClassSupports(!optimizeClassSupports)
                     }
                     data-checked={optimizeClassSupports || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Class Supports
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Optimize Class Supports
                        </Text>
                     </div>

                     <Checkbox
                        checked={optimizeClassSupports}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() => setDetect(!detect)}
                     data-checked={detect || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Inference
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Model Inference
                        </Text>
                     </div>

                     <Checkbox
                        checked={detect}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
                  <UnstyledButton
                     onClick={() =>
                        setVisualizeDetections(!visualizeDetections)
                     }
                     data-checked={visualizeDetections || undefined}
                     className={classes.button}
                  >
                     <div className={classes.body}>
                        <Text c="dimmed" size="xs" lh={1} mb={5}>
                           Visualization
                        </Text>
                        <Text fw={500} size="sm" lh={1}>
                           Visualize Detections
                        </Text>
                     </div>

                     <Checkbox
                        checked={visualizeDetections}
                        onChange={() => { }}
                        tabIndex={-1}
                        styles={{ input: { cursor: "pointer" } }}
                     />
                  </UnstyledButton>
               </>
            )}
         </SimpleGrid>
         <TextInput
            mt="md"
            name="name"
            label="Pipeline Name"
            placeholder="Pipeline Name"
            value={name}
            required={true}
            onChange={(event) => setName(event.currentTarget.value)}
         />
         <TextInput
            mt="md"
            name="slurm"
            label="Slurm Account that will be Charged"
            placeholder="Slurm Account"
            value={slurm}
            required={true}
            onChange={(event) => setSlurm(event.currentTarget.value)}
         />

         <Group mt="lg" justify="right" mr="lg">
            <Button onClick={() => {
               if (objectDetection) {
                  makeObjectDetectionPipe();
               } else {
                  handleCreateJob();
               }
            }}>
               Create New Job
            </Button>
         </Group>
      </>
      // </div>
   );
}
