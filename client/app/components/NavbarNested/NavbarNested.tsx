import { ScrollArea } from "@mantine/core";
import {
  IconNotes,
  IconCalendarStats,
  IconGauge,
  IconLock,
  IconMap2,
} from "@tabler/icons-react";
import { UserButton } from "../UserButton/UserButton";
import { LinksGroup } from "../NavbarLinksGroup/NavbarLinksGroup";
import classes from "./NavbarNested.module.css";
import { useLoaderData } from "@remix-run/react";

interface NavStep {
  steps: [];
  pipeid: string;
}

export function NavbarNested({ steps, pipeid }: NavStep) {
  // loader in pipeline.$pipeid.tsx must return { pipeid }
  //const { pipeid } = useLoaderData() as { pipeid?: string };
  const pathBase = `/pipeline/${pipeid}`;
  var newSteps = {};
  for (const step of steps) {
    newSteps[step[0]] = step[1];
  }
  const mockdata = [
    {
      label: "Overview",
      icon: IconGauge,
      initiallyOpened: true,
      links: [
        {
          label: "Pipeline Overview",
          link: `${pathBase}/overview`,
          done: true,
        },
      ],
    },
    newSteps.hasOwnProperty("Preprocessing") && {
      label: "Data Preprocessing",
      icon: IconNotes,
      initiallyOpened: true,
      links: [
        {
          label: "Import Dataset",
          link: pathBase + "/preprocessing" + "/data-col",
          done: newSteps["Preprocessing"] > 0,
        },
      ],
    },
    newSteps.hasOwnProperty("Extracting Frames") && {
      label: "Frame Extraction",
      icon: IconNotes,
      initiallyOpened: true,
      links: [
        {
          label: "Frame Extraction",
          link: pathBase + "/data-mov" + "/extract-frames",
          done: newSteps["Extracting Frames"] > 0,
        },
      ],
    },
    newSteps.hasOwnProperty("Image Croping") && {
      label: "Image Cropping",
      icon: IconNotes,
      initiallyOpened: true,
      links: [
        {
          label: "Crop Images",
          link: pathBase + "/preprocessing" + "/img-crop",
          done: newSteps["Image Croping"] > 0,
        },
      ],
    },
    newSteps.hasOwnProperty("Training") && {
      label: "Training",
      icon: IconCalendarStats,
      initiallyOpened: true,
      links: [
        {
          label: "Model Selection",
          link: pathBase + "/training" + "/model-sel",
          done: newSteps["Training"] > 0,
        },
        {
          label: "Labeling",
          link: pathBase + "/training" + "/labeling",
          done: newSteps["Training"] > 50,
        },
      ],
    },
    newSteps.hasOwnProperty("Inference") && {
      label: "Inference",
      icon: IconLock,
      initiallyOpened: true,
      links: [
        {
          label: "Model Selection",
          link: `${pathBase}/inference/model-sel`,
          done: newSteps["Inference"] > 0,
        },
      ],
    },
    newSteps.hasOwnProperty("Visualization") && {
      label: "Visualization",
      icon: IconLock,
      initiallyOpened: true,
      links: [
        {
          label: "Heatmap",
          link: `${pathBase}/visualization/heatmap`,
          done: newSteps["Visualization"] > 0,
        },
        {
          label: "Gallery",
          link: `${pathBase}/visualization/gallery/1`,
          done: newSteps["Visualization"] > 0,
        },
      ],
    },
    newSteps.hasOwnProperty("Detection") && {
      label: "Detection",
      icon: IconLock,
      initiallyOpened: true,
      links: [
        {
          label: "Object Detection",
          link: `${pathBase}/object_detector/configure`,
          done: newSteps["Detection"] > 0,
        },
        {
          label: "Download Results",
          link: `${pathBase}/object_detector/download`,
          done: newSteps["Detection"] > 0,
        },
      ],
    },
    newSteps.hasOwnProperty("Classifier") && {
      label: "Classification",
      icon: IconLock,
      initiallyOpened: true,
      links: [
        {
          label: "Object Classification",
          link: `${pathBase}/classifier/setup`,
          done: newSteps["Classifier"] > 0,
        },
        {
          label: "Download Results",
          link: `${pathBase}/classifier/download`,
          done: newSteps["Classifier"] > 0,
        },
      ],
    },
    newSteps.hasOwnProperty("Heatmap") && {
      label: "Shapefile",
      icon: IconMap2,
      initiallyOpened: true,
      links: [
        {
          label: "Generate Shapefiles",
          link: `${pathBase}/shapefile/generate`,
          done: newSteps["Heatmap"] > 0,
        },
        {
          label: "Visualize Shapefiles",
          link: `${pathBase}/shapefile/visualize`,
          done: newSteps["Heatmap"] > 0,
        },
      ],
    },
  ].filter(Boolean);
  return (
    <nav className={classes.navbar}>
      <ScrollArea className={classes.links}>
        <div className={classes.linksInner}>
          {mockdata.map((group) => (
            <LinksGroup key={group.label} {...group} />
          ))}
        </div>
      </ScrollArea>
      <div className={classes.footer}>
        <UserButton />
      </div>
    </nav>
  );
}
