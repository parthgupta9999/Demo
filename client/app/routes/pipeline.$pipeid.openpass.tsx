import { Link, useLoaderData, Form, useNavigate } from "@remix-run/react";
//import { Button, Card, Group, Select, Stack, TextInput, } from "@mantine/core";
import { Button, Stack, Card, Group } from "@mantine/core";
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
import axios from "axios";

export default function TrainModelSel() {
  const navigate = useNavigate();
  const pipeId = useLoaderData().pipeid;
  const [dataloc, setdataloc] = useState("");
  const [openPass, setOpenPass] = useState("");
  const [cookie, setCookie] = useCookies(["tapis-token"]);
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
  const handleSubmit = (values) => {
    console.log(values);
    let newTab = null;

    let value = {
      datadir: values["trainsystem"] + "/" + values["dataloc"],
    };
    setOpenPass(encodeURIComponent(value["datadir"]));
    try {
      axios.get(
        `http://10.43.195.204:30080/cgi-bin/callms.py?ms=i54292openpass&port=54292&path=/cgi-bin/&state=user&code=user&page=runDigiAgri.py&p1=flyDigiagri&p3=${cookie["tapis-token"]["access_token"]}&p4=${value["datadir"]}`,
      );
      //SubmitData("/enable_digag_mode", value, cookie["tapis-token"]["access_token"])
      const openPassUrl = "http://10.43.195.204:30080/cgi-bin/callms.py?state=user&code=user&ms=i54292openpass&port=54292&path=/&page=index.html";
      newTab = window.open(openPassUrl, '_blank', 'noopener,noreferrer');

    } catch (err) {
      console.error("Error enabling OpenPass mode:", err);
      if (newTab) newTab.close();
      alert("Error enabling OpenPass mode. Please try again.");
    }
  };

  function getSystems(systems, loading) {
    if (!loading) {
      return systems["result"].map((x) => x["id"]);
    }
    return [];
  }
  return (
    <div>
      <Stack>
        <HeroTitle title="OpenPass Upload Location" />
          <Formik
            initialValues={{
              dataloc: "",
              trainsystem: "",
            }}
            onSubmit={(values) => handleSubmit(values)}
          >
            <form>
              {/* <p>
        Please select the  and other settings for the training task.
      </p> */}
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
                label="Data Location"
                description="Enter full path to where data should be uploaded"
                required={false}
                placeholder="path/to/data"
                name="dataloc"
                value={dataloc}
                onChange={(event) => setdataloc(event.currentTarget.value)}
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
      </Stack>
    </div>
  );
}

export async function loader({ params, request }) {
  return {
    pipeid: params.pipeid,
  };
}
