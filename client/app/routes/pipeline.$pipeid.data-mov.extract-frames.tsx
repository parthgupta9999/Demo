import { Select, Stack } from "@mantine/core";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { FormEvent, useState } from "react";
import { HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { allowed_systems, getC, SubmitData } from "~/utils/utils";
import "../styles/img-crop.css";

export default function ExtractFrames() {
  interface LoaderData {
    token: string;
    pipeid: string;
  }
  const navigate = useNavigate();
  const [system, setSystem] = useState("");
  const [destDir, setDestDir] = useState("");
  const [videoUrl, setVideoUrl] = useState("");

  const { token, pipeid } = useLoaderData<LoaderData>();
  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault(); // keep SPA flow; don’t let the browser reload

    // Require all three fields to be non-empty (no format checks)
    if (!system || !destDir || !videoUrl) {
      alert("Please select a Training System, enter a Destination Directory, and provide a Video/Stream URL.");
      return;
    }

    SubmitData(
      `/extract-frames/${pipeid}`,
      {
        destDir,
        system,
        url: videoUrl,
      },
      token,
    )
      .then(() => {
        navigate(`/pipeline/${pipeid}/overview`);
      })
      .catch((e) => {
        alert("Job submission failed, Please check the inputs and retry.");
      });
  }


  return (
    <Stack>
      <HeroTitle title={"Data Preprocessing : Extract Frames"}></HeroTitle>
      <form onSubmit={handleSubmit}>
        <div className="out-container">
          <div>
            <label htmlFor="trainsystem" className="form-label">
              Training System
            </label>
            <Select
              mt="md"
              comboboxProps={{ withinPortal: true }}
              data={allowed_systems}
              label="Training System"
              placeholder="Pick one Training System"
              defaultValue=""
              value={system}
              name="trainsystem"
              onChange={(value, option) => setSystem(value || "")}
            />
          </div>
          <div className="inner-container">
            <label htmlFor="videoUrl" className="form-label">
              Video / Stream URL
            </label>
            <input
              id="videoUrl"
              type="text"
              placeholder="Enter URL of the video stream"
              name="videoUrl"
              value={videoUrl}
              onChange={(event) => setVideoUrl(event.target.value)}
              className="form-input"
              autoComplete="off"
            />
          </div>

          <div className="inner-container">
            <label htmlFor="destDir" className="form-label">
              Destination Image Directory
            </label>
            <input
              id="destDir"
              type="text"
              placeholder="Enter full path to destination directory"
              name="destDir"
              onChange={(event) => setDestDir(event.target.value)}
              className="form-input"
            />
          </div>
          <button type="submit" className="submit-button">
            Submit
          </button>
        </div>
      </form>
    </Stack>
  );
}

export async function loader({ params, request }) {
  return {
    pipeid: params.pipeid,
    token: getC(request.headers.get("Cookie")),
  };
}
