// import { Link, useLoaderData } from "@remix-run/react";
import { Button, Card, Group, Stack } from "@mantine/core";
import { Link, useLoaderData, useNavigate } from "@remix-run/react";
import { useState, useEffect } from "react";
import axios from "axios";
import { StatisticsWidgets } from "~/components/DashboardWidgets/StatisticsWidgets";
import { HeroSubTitle, HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { PipelineInfoTable } from "~/components/PipelineInfoTable/PipelineInfoTable";
import { StatesStepper } from "~/components/StatesStepper/StatesStepper";
import {
  StatsCard_inf,
  StatsCard_pre,
  StatsCard_train,
} from "~/components/StatsCard/StatsCard";
import {
  cancelCurrentJob,
  downloadData,
  downloadDataURL,
  fetchAndReturnData,
  getC,
} from "~/utils/utils";
import { useCookies } from "react-cookie";
// import axios from "axios";

export default function DemoPage() {
  const pipeId = useLoaderData().pipeid;
  const step = useLoaderData().step;
  const steps = useLoaderData().steps;
  const navigate = useNavigate();
  console.log("step");
  console.log(step);
  const [cookie, setCookie] = useCookies(["tapis-token"]);
  const [jobStatus, setJobStatus] = useState<any>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  console.log(cookie['tapis-token'])
  var newSteps = {};
  for (const step of steps) {
    newSteps[step[0]] = step[1];
  }

  //const trainstats=useLoaderData().trainstats;
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAndReturnData(
        "/updatejobs/" + pipeId + "/" + step,
        cookie["tapis-token"]["access_token"],
      ).then(
        (result) => {
          if (result !== step) {
            navigate(".", { replace: true });
          }
        },

        (error) => {
          console.log(error);
        },
      );
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  function handleJobCancel() {
    cancelCurrentJob(pipeId, cookie["tapis-token"]["access_token"])
      .then(() => {
        console.log("Job Successfuly cancelled.");
        alert("Job Successfuly cancelled.");
      })
      .catch(() => {
        console.error("Job cancellation failed.");
        alert("Job cancellation failed.");
      });
  }

  return (
    <Stack>
      <HeroTitle title={`Job #${pipeId} Overview`} />
      <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
        <StatesStepper parts={steps}  pid={Number(pipeId)}/>

        <Group justify="right" mr="lg">
          {/*


          <Link to={downloadDataURL(pipeId, "pre_dataset")}>
            <Button disabled={step < 2}>
              Download Preprocessed Dataset
            </Button>
          </Link>

          <Link to={downloadDataURL(pipeId, "labeled_dataset")}>
            <Button disabled={step < 5}>
              Download Fully Labeled Dataset
            </Button>
          </Link>
*/}
          <Link to={downloadDataURL(pipeId)}>
            <Button disabled={step < 5}>Download Trained Model</Button>
          </Link>
          {/*
          <Button disabled={step < 5} >
            Upload to Model Commons
          </Button>

*/}

          <Link to={downloadDataURL(pipeId)}>
            <Button disabled={step < 7}>Download Inference Result</Button>
          </Link>
{/*          <Button onClick={handleGetStatus} loading={statusLoading}>
            Get Status
          </Button>*/}

          <Button onClick={handleJobCancel}>Cancel Job</Button>

          {/*

          {step != 7 &&
            <Link to={`/pipeline/${pipeId}/training/model-sel`}>
              <Button disabled={step == 1 || step == 4 || step == 6}>
                Next Step
              </Button>
            </Link>
          }

*/}
        </Group>
      </Card>

      {/* The progress bar */}
      {/*(step == 1) &&
        <StatsCard_pre />
      */}

      {/*step == 4 &&
       <StatsGroup data={trainstats}/> 
      */}

      {/*step == 6 &&
        <StatsCard_inf />
      */}

      {/*step > 4 && (
        <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
          <Stack>
            <HeroTitle title="Training Statistics" />
            <StatisticsWidgets />
          </Stack>
        </Card>
      )*/}

      {/*
      <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
        <HeroSubTitle title="Detailed Pipeline Information" />

        <PipelineInfoTable pid={pipeId} />
      </Card>
*/}
    </Stack>
  );
}

export async function loader({ params, request }) {
  console.log(request.headers.get("Cookie"));
  await fetchAndReturnData(
    `/getpipe/${params.pipeid}`,
    getC(request.headers.get("Cookie")),
  ).then((res) => {
    params.step = parseInt(res);
  });
  await fetchAndReturnData(
    `/getpipesteps/${params.pipeid}`,
    getC(request.headers.get("Cookie")),
  ).then((res) => {
    params.steps = res;
  });
  /*await fetchAndReturnData(`/getpipe/${params.pipeid}/trainstats`,getC(request.headers.get("Cookie"))).then((res) => {
    params.trainstats = res;
  }
  );*/
  return params;
}
