import { Link, useLoaderData, Form, useNavigate } from "@remix-run/react";
//import { Button, Card, Group, Select, Stack, TextInput, FileInput, } from "@mantine/core";
import { Button, Stack, Card, Group, FileInput, Checkbox } from "@mantine/core";
import { HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { useState } from "react";
//import { useForm } from '@mantine/form';
import { fetchAndReturnData, SubmitData, getC } from "~/utils/utils";
import { redirect } from "@remix-run/react";
import { useCookies } from "react-cookie";
import FormikTapisFileWrapper from "~/components/FileExplorer/FormikTapisFileWrapper";
import { ClientOnly } from "remix-utils/client-only";
import { Formik } from "formik";
import { Systems } from "@tapis/tapis-typescript";
import { Systems as SystemsHooks } from "@tapis/tapisui-hooks";
import {
  TextInput,
  Textarea,
  PasswordInput,
  Input,
  //Checkbox,
  Switch,
  NumberInput,
  Slider,
  Select,
  RadioGroup,
  Chips,
  MultiSelect,
  SubmitButton,
} from "~/components/formik-mantine/index";
import { Files } from "@tapis/tapis-typescript";
import { Files as FilesHooks } from "@tapis/tapisui-hooks";

export default function TrainModelSel() {
  const navigate = useNavigate();
  const pipeId = useLoaderData().pipeid;
  const [lr, setlr] = useState(0.0001);
  const [bs, setbs] = useState(16);
  const [labels, setlabels] = useState(25);
  const [epochs, setepochs] = useState(2);
  const [gpus, setgpus] = useState(1);
  const [algo, setalgo] = useState("fixmatch");
  const [model, setmodel] = useState("vit_base_patch16_224");
  const [dataloc, setdataloc] = useState("");
  const [cookie, setCookie] = useCookies(["tapis-token"]);
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState(false);
  console.log("cookie");
  console.log(cookie);
  const {
    data: systemsData,
    isLoading: systemsIsLoading,
    error: systemsError,
  } = SystemsHooks.useList({
    listType: Systems.ListTypeEnum.All,
    select: "allAttributes",
  });
  const [system, setSystem] = useState("");
  /*const form = useForm({
    mode: 'uncontrolled',
    initialValues: {
  datadir:'',
  lr:0.0001,
  bs:16,
  labels:25,
  epochs:2,
  gpus:1,
  algo:'fixmatch',
  model: 'vit_base_patch16_224'
    },
  });*/

  async function read(file, values) {
    let response = "";
    if (file !== null) {
      const fileReader = new FileReader();
      //let response =  fileReader.readAsText(file)
      const response = await file.text();
      console.log("in read func");
      console.log(response);
      let value = {
        datadir: "tapis://" + values["trainsystem"] + "/" + values["dataloc"],
        l: values["lr"],
        b: values["bs"],
        label: values["labels"],
        epoch: values["epochs"],
        gpu: values["gpus"],
        alg: values["algo"],
        mode: values["model"],
        jsonfile: response,
      };
      SubmitData(
        "/settrain/" + pipeId,
        value,
        cookie["tapis-token"]["access_token"],
      );
      if (checked) {
        navigate("/pipeline/" + pipeId + "/overview");
      } else {
        navigate("/pipeline/" + pipeId + "/training/labeling");
      }
    } else {
      let value = {
        datadir: "tapis://" + values["trainsystem"] + "/" + values["dataloc"],
        l: values["lr"],
        b: values["bs"],
        label: values["labels"],
        epoch: values["epochs"],
        gpu: values["gpus"],
        alg: values["algo"],
        mode: values["model"],
        jsonfile: response,
      };
      SubmitData(
        "/settrain/" + pipeId,
        value,
        cookie["tapis-token"]["access_token"],
      );
      if (checked) {
        navigate("/pipeline/" + pipeId + "/overview");
      } else {
        navigate("/pipeline/" + pipeId + "/training/labeling");
      }
    }
  }
  const handleSubmit = async (values) => {
    try {
      console.log(values);

      const fullPath = values["dataloc"];
      const systemId = values["trainsystem"];

      if (!cookie || !cookie["tapis-token"]["access_token"]) {
        alert("Error: Authentication token not found. Please log in again.");
        return;
      }

      const baseUrl = "https://icicleai.tapis.io";
      const token = cookie["tapis-token"]["access_token"] || "";

      if (!token || token.trim() === "") {
        alert("Error: Authentication token is empty. Please log in again.");
        return;
      }

      if (!systemId || !fullPath) {
        alert("Error: System ID or data path is missing.");
        return;
      }

      const pathSegments = fullPath.split('/').map(segment =>
        segment ? encodeURIComponent(segment) : ''
      ).join('/');

      const apiUrl = `${baseUrl}/v3/files/ops/${systemId}${pathSegments}`;
      console.log("API URL:", apiUrl);

      const response = await fetch(apiUrl, {
        method: 'GET',
        headers: {
          'X-Tapis-Token': token,           
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        const errorText = await response;
        console.error("API Response Error:", {
          status: response.status,
          statusText: response.statusText,
          body: errorText,
          headers: Object.fromEntries(response.headers.entries())
        });

        if (response.status === 404) {
          throw new Error(`Path not found (404). Please check the system and path.`);
        } else if (response.status === 403) {
          throw new Error(`Access denied (403). Please check your permissions.`);
        } else if (response.status === 401) {
          throw new Error(`Authentication failed (401). Token may be expired or invalid. Please log in again.`);
        } else {
          throw new Error(`HTTP error! status: ${response.status} - ${errorText}`);
        }
      }

      const data = await response.json();

      if (!data.result || data.result.length === 0) {
        alert("Error: No files found in the given path.");
        return;
      }

      const imageFiles = data.result
        .filter((f) => f.type === "file" && f.name)
        .filter((f) => {
          const extension = f.name.split('.').pop()?.toLowerCase();
          return ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'webp','tif'].includes(extension || '');
        });

      if (imageFiles.length === 0) {
        alert("Error: No image files found in the given path.");
        return;
      }
      console.log(`Found ${imageFiles.length} image files`);

      await read(file, values);

    } catch (err) {
      console.error("Error in handleSubmit:", err);

      if (err.message?.includes('401')) {
        alert("Error: Authentication failed. Your session may have expired. Please log in again.");
      } else if (err.message?.includes('403')) {
        alert("Error: Access denied. Please check your permissions for this system and path.");
      } else if (err.message?.includes('404')) {
        alert("Error: Path not found. Please verify the system ID and path are correct.");
      } else if (err.name === 'TypeError' && err.message.includes('fetch')) {
        alert("Error: Network connection failed. Please check your internet connection.");
      } else {
        alert("An error occurred while checking the path: " + (err.message || err));
      }
    }
  };
  let pre;
  if (useLoaderData().pre != "true") {
    pre = (
      <FormikTapisFileWrapper
        label="Data Location"
        description="Enter full path to data"
        required={false}
        placeholder="path/to/data"
        name="dataloc"
        value={dataloc}
        systemId={system}
        disabled={!system}
        files={false}
        dirs={true}
      />
    );
  } else {
    pre = null;
  }

  let til;
  if (algo != "regression") {
    til = (
      <TextInput
        mt="md"
        label="Learning Rate"
        name="lr"
        placeholder="Learning Rate"
        value={lr}
        onChange={(event) => setlr(event.currentTarget.value)}
      />
    );
  } else {
    til = null;
  }

  let lil;
  if (algo != "regression") {
    lil = (
      <TextInput
        mt="md"
        name="labels"
        label="Number of Labels per Class"
        placeholder="Labels"
        value={labels}
        onChange={(event) => setlabels(event.currentTarget.value)}
      />
    );
  } else {
    lil = null;
  }

  let mil;
  if (algo != "regression") {
    console.log(useLoaderData().pre);
    mil = (
      <Select
        mt="md"
        data={[
          "vit_base_patch16_224",
          "vit_base_patch16_96",
          "vit_small_patch2_32",
          "vit_tiny_patch2_32",
        ]}
        label="Model Selection"
        placeholder="Pick one model"
        defaultValue="vit_base_patch16_224"
        value={model}
        //onSelect={(selectedValue) => setmodel(selectedValue)}
        onChange={(value, option) => setmodel(value)}
        name="model"
      />
    );
  } else {
    mil = null;
  }
  function getSystems(systems, loading) {
    if (!loading) {
      return systems["result"].map((x) => x["id"]);
    }
    return [];
  }

  return (
    <div>
      <Stack>
        <Formik
          initialValues={{
            dataloc: "",
            jsonfile: "",
            trainsystem: "",
            bs: "16",
            epochs: "2",
            gpus: "1",
            algo: "fixmatch",
            labels: "25",
            lr: ".0001",
            model: "vit_base_patch16_224",
          }}
          onSubmit={(values) => handleSubmit(values)}
        >
          <form>
            <HeroTitle title="Training Model Selection" />
            {/* <p>
        Please select the  and other settings for the training task.
      </p> */}
            <Select
              mt="md"
              comboboxProps={{ withinPortal: true }}
              data={
                ["expanse-tapis"]
                // systemsIsLoading
                //   ? []
                //   : getSystems(systemsData, systemsIsLoading)
              }
              label="Training System"
              placeholder="Pick one Training System"
              defaultValue="expanse-tapis"
              value={system}
              name="trainsystem"
              onChange={(value, option) => setSystem(value)}
            />
            {pre}
            <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
              {til}
              <TextInput
                mt="md"
                name="bs"
                label="Batch Size"
                placeholder="Batch Size"
                value={bs}
                onChange={(event) => setbs(event.currentTarget.value)}
              />
              {lil}
              <TextInput
                mt="md"
                name="epochs"
                label="Number of Training Epochs"
                placeholder=""
                value={epochs}
                onChange={(event) => setepochs(event.currentTarget.value)}
              />

              <TextInput
                mt="md"
                label="Number of GPUs"
                placeholder="GPUs"
                name="gpus"
                value={gpus}
                onChange={(event) => setgpus(event.currentTarget.value)}
              />

              <Select
                mt="md"
                comboboxProps={{ withinPortal: true }}
                data={[
                  "fixmatch",
                  "mixmatch",
                  "adamatch",
                  "flexmatch",
                  "regression",
                ]}
                label="Training Algorithm"
                placeholder="Pick one SSL algorithm"
                defaultValue="fixmatch"
                value={algo}
                name="algo"
                onChange={(value, option) => setalgo(value)}
              />

              {mil}
              <Checkbox
                mt="md"
                label="I have a labeled images json that I wish to upload"
                checked={checked}
                onClick={(event) => setChecked(!checked)}
              />
              {checked && (
                <FileInput
                  mt="md"
                  s
                  placeholder="Input JSON"
                  label="Labeled Images JSON"
                  value={file}
                  onChange={setFile}
                />
              )}

              <Group justify="flex-end" mt="md">
                <SubmitButton>Submit</SubmitButton>
              </Group>
            </Card>
          </form>
        </Formik>
      </Stack>
    </div>
  );
}

export async function loader({ params, request }) {
  const x = await fetchAndReturnData(
    "/getpre/" + params.pipeid,
    getC(request.headers.get("Cookie")),
  );
  return {
    pipeid: params.pipeid,
    pre: x.toString(),
  };
}