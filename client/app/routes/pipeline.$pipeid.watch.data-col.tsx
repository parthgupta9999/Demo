import { Button, Stack, Card, Group } from "@mantine/core";
import { Link, useLoaderData } from "@remix-run/react";
import {
  HeroTitle,
  HeroSubSubTitle,
  HeroSubTitle,
} from "~/components/HeroTitle/HeroTitle";
import { PipelineInfoTable } from "~/components/PipelineInfoTable/PipelineInfoTable";
import { StatesStepper } from "~/components/StatesStepper/StatesStepper";
import { StatsCard_inf } from "~/components/StatsCard/StatsCard";
import { useState } from "react";
import { DropzoneButton } from "~/components/DropzoneButton/DropzoneButton";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { useForm } from "@mantine/form";
import axios from "axios";
import { SubmitData, fetchAndReturnData, getC } from "~/utils/utils";
import { redirect } from "@remix-run/node";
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
  Checkbox,
  Switch,
  NumberInput,
  Slider,
  Select,
  RadioGroup,
  Chips,
  MultiSelect,
  SubmitButton,
} from "~/components/formik-mantine/index";

export default function DataCollect() {
  const pipeId = useLoaderData().pipeid;
  const step = useLoaderData().step;
  const [useCustomDataset, setUseCustomDataset] = useState(false);
  const navigate = useNavigate();
  const [dataloc, setdataloc] = useState("");
  const [shploc, setshploc] = useState("");
  const [csvloc, setcsvloc] = useState("");
  const [geoloc, setgeoloc] = useState("");
  const {
    data: systemsData,
    isLoading: systemsIsLoading,
    error: systemsError,
  } = SystemsHooks.useList({
    listType: Systems.ListTypeEnum.All,
    select: "allAttributes",
  });
  const [system, setSystem] = useState("");

  const [cookie, setCookie] = useCookies(["tapis-token"]);

  const handleSubmit = (values) => {
    console.log(values);
    let value = {
      datalo: "tapis://" + values["trainsystem"] + "/" + values["datalo"],
      geolo: values["geolo"],
    };
    console.log(value);
    SubmitData(
      "/setwatch/" + pipeId,
      value,
      cookie["tapis-token"]["access_token"],
    )
      .then((res) => {
        // Fetch the updated step value from the backend
        return fetchAndReturnData(
          `/getpipe/${pipeId}`,
          cookie["tapis-token"]["access_token"],
        );
      })
      .then((step) => {
        if (parseInt(step, 10) === 1) {
          navigate(`/pipeline/${pipeId}/preprocessing/data-col`);
        } else if (parseInt(step, 10) === 2) {
          navigate(`/pipeline/${pipeId}/training/model-sel`);
        } else {
          navigate(`/pipeline/${pipeId}/overview`);
        }
      });
  };

  function getSystems(systems, loading) {
    if (!loading) {
      return systems["result"].map((x) => x["id"]);
    }
    return [];
  }

  return (
    <Stack>
      <HeroTitle title={`User Data watch`} />
      <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
        <Formik
          initialValues={{
            datalo: "",
            trainsystem: "",
            geolo: "",
          }}
          onSubmit={(values) => handleSubmit(values)}
        >
          <form>
            <Select
              mt="md"
              comboboxProps={{ withinPortal: true }}
              data={["expanse-tapis"]}
              label="Training System"
              placeholder="Pick one Training System"
              defaultValue=""
              value={system}
              name="trainsystem"
              onChange={(value, option) => setSystem(value)}
            />

            <FormikTapisFileWrapper
              name={`datalo`}
              label="Source Data Location"
              required={false}
              description="Enter full path to source data"
              systemId={system}
              disabled={!system}
              files={false}
              dirs={true}
            />

            <Group justify="flex-end" mt="md">
              <SubmitButton>Submit</SubmitButton>
            </Group>
          </form>
        </Formik>
      </Card>
    </Stack>
  );
}

export async function loader({ params, request }) {
  const step = await fetchAndReturnData(
    `/getpipe/${params.pipeid}`,
    getC(request.headers.get("Cookie")),
  );
  return {
    pipeid: params.pipeid,
    step: parseInt(step, 10), // Ensuring it's a number
  };
}
