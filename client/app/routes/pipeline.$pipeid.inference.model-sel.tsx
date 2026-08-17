// import { Link, useLoaderData } from "@remix-run/react";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { useForm } from "@mantine/form";
import {
  Button,
  Card,
  Group,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
} from "@mantine/core";
//import { Button, Card, Group, Select, Stack, TextInput, } from "@mantine/core";
// import axios from "axios";
import { DropzoneButton } from "~/components/DropzoneButton/DropzoneButton";
import { useState } from "react";
import { HeroSubTitle, HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { fetchAndReturnData, SubmitData, getC } from "~/utils/utils";
import { useCookies } from "react-cookie";
import FormikTapisFileWrapper from "~/components/FileExplorer/FormikTapisFileWrapper";
import { Formik } from "formik";
import { Systems } from "@tapis/tapis-typescript";
import { Systems as SystemsHooks } from "@tapis/tapisui-hooks";
import {
  TextInput,
  Textarea,
  PasswordInput,
  Input,
  Checkbox,
  NumberInput,
  Slider,
  Select,
  RadioGroup,
  Chips,
  MultiSelect,
  SubmitButton,
} from "~/components/formik-mantine/index";

export default function InfModelSel() {
  const pipeId = useLoaderData().pipeid;
  const [useQuantization, setUseQuantization] = useState(false);
  const [useGPU, setUseGPU] = useState(false);
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [dataloc, setdataloc] = useState("");
  const navigate = useNavigate();
  const [cookie, setCookie] = useCookies(["tapis-token"]);
  const {
    data: systemsData,
    isLoading: systemsIsLoading,
    error: systemsError,
  } = SystemsHooks.useList({
    listType: Systems.ListTypeEnum.All,
    select: "allAttributes",
  });
  const [system, setSystem] = useState("");

  const models_avl = useLoaderData().models_avl;
  const ds_dir = useLoaderData().ds_dir;

  const form_upload_model = useForm({
    mode: "uncontrolled",
    initialValues: {
      model_config: null,
    },
  });

  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      inferenceTask: "Growth Stage Classification",
      field: "NorthWest_corn",
      InfBackend: "PyTorch",
      dataset_dir: ds_dir,
      model: models_avl[0],
      useGPU: false,
      useQuantization: false,
    },
  });

  const handleSubmit_upload_model = (values) => {
    SubmitData(`/api/pipeline/${pipeId}/inf/upload_model`, values);
    console.log(values);
    navigate(0);
  };

  const handleSubmit = (values: typeof form.values) => {
    console.log(values);
    // axios.post('/api/pipeline', values);
    SubmitData(
      `/api/pipeline/${pipeId}/inf/submit`,
      values,
      cookie["tapis-token"]["access_token"],
    );
    navigate(`/pipeline/${pipeId}/overview`);
  };
  function getSystems(systems, loading) {
    if (!loading) {
      return systems["result"].map((x) => x["id"]);
    }
    return [];
  }
  return (
    <Stack>
      <HeroTitle title="Inference Model Selection" />

      <p>
        Please select the inference task, field, dataset, model, and other
        settings for the inference task.
      </p>

      {/*<form onSubmit={form_upload_model.onSubmit(handleSubmit_upload_model)}>
        <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
          <Group gap="10">
            <Text fw={500}>Upload Trained Model</Text>
            <Switch
              onLabel="On"
              offLabel="Off"
              onChange={() => setUseCustomModel((v) => !v)}
            />
          </Group>
          {useCustomModel && (
            // <DropzoneButton prompt="Upload your trained model and corresponding config json file" upLoadPath="/uploads/tmp_uploaded_model/" />

            // <TextInput
            //   label="Data Location"
            //   description="Enter full path to data"
            //   placeholder="path/to/data"
            //   value={dataloc}
            //   onChange={(event) => setdataloc(event.currentTarget.value)}
            // />
            <>
              { <TextInput
                mt="md"
                label="Model Weight"
                placeholder="Enter full path to model weight"
                {...form_upload_model.getInputProps('model_path')}
              /> 
              <TextInput
                mt="md"
                label="Model Config"
                placeholder="Enter full path to model config json file"
                {...form_upload_model.getInputProps("model_config")}
              />
            </>
          )}
        </Card>
        {useCustomModel && (
          <Group justify="flex-end" mt="md">
            <Button type="submit">Submit</Button>
          </Group>
        )}
      </form>
*/}
      {/*
        <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
          <HeroSubTitle title="Inference Task Settings" />
          <Select
            name
            mt="md"
            comboboxProps={{ withinPortal: true }}
            data={["Growth Stage Classification", "Defoliation Detection"]}
            placeholder="Pick one inference task"
            label="Inference Task"
            {...form.getInputProps("inferenceTask")}
          />

          <Select
            mt="md"
            comboboxProps={{ withinPortal: true }}
            data={["NorthWest_corn", "SouthEast_corn"]}
            placeholder="Pick one field"
            label="Field"
            {...form.getInputProps("field")}
          />

          <TextInput
            mt="md"
            label="Dataset Path"
            value={ds_dir}
            placeholder="Enter full path to dataset"
            {...form.getInputProps("dataset_dir")}
          />

           <Select
            mt="md"
            comboboxProps={{ withinPortal: true }}
            data={ds_avl}
            placeholder="Pick one dataset"
            label="Inference  Dataset"
            {...form.getInputProps('dataset')}
          /> 
        </Card>
*/}
      <Formik
        initialValues={{
          dataloc: "",
          datasystem: "",
          inferenceTask: "Growth Stage Classification",
          field: "NorthWest_corn",
          InfBackend: "PyTorch",
          dataset_dir: ds_dir,
          model: models_avl[0],
          useGPU: false,
          useQuantization: false,
        }}
        onSubmit={(values) => handleSubmit(values)}
      >
        <form>
          <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
            <HeroSubTitle title="Inference Model Selection" />

            <Stack mt="md">
              <Select
                mt="md"
                comboboxProps={{ withinPortal: true }}
                data={["expanse-tapis"]}
                label="Data System"
                placeholder="Pick System with Data"
                defaultValue=""
                value={system}
                name="datasystem"
                onChange={(value, option) => setSystem(value)}
              />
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
              <Select
                mt="sd"
                name="model"
                comboboxProps={{ withinPortal: true }}
                data={models_avl}
                placeholder="Pick one model to use for inference"
                label="Inference Model Name"
                {...form.getInputProps("model")}
              />

              <Group gap="10">
                <Text fw={500}>Use Quantization</Text>
                <Switch
                  name="useQuantization"
                  onLabel="On"
                  offLabel="Off"
                  onChange={() => setUseQuantization((v) => !v)}
                />
              </Group>

              {/*            <Group gap="10">
              <Text fw={500}>Use GPU</Text>
              <Switch
                name="useGPU"
                onLabel="On"
                offLabel="Off"
                onChange={() => setUseGPU((v) => !v)}
              />
            </Group>
            {useGPU && (
              <NumberInput
                {...form.getInputProps("Number of GPUs")}
                label="Number of GPUs"
                min={1}
                max={100}
                defaultValue={2}
              />
            )}
*/}

              <Stack gap="1">
                <Text fw={500}>Inference Backend</Text>
                <SegmentedControl
                  id="inferenceBackend"
                  radius="xl"
                  size="md"
                  name="InfBackend"
                  data={["PyTorch", "TensorRT", "TVM"]}
                  {...form.getInputProps("InfBackend")}
                />
              </Stack>
            </Stack>
            <Group justify="flex-end" mt="md">
              <SubmitButton>Submit</SubmitButton>
            </Group>
          </Card>
        </form>
      </Formik>
    </Stack>
  );
}

export async function loader({ params, request }) {
  await fetchAndReturnData(
    `/api/pipeline/${params.pipeid}/inf/models_avl`,
    getC(request.headers.get("Cookie")),
  ).then((res) => {
    params.models_avl = res.models;
  });
  await fetchAndReturnData(
    `/api/pipeline/${params.pipeid}/inf/ds_dir`,
    getC(request.headers.get("Cookie")),
  ).then((res) => {
    params.ds_dir = res.ds_dir;
  });
  // console.log(params);
  return params;
}
