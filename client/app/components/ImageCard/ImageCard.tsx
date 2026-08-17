import { Card, Image, Text } from "@mantine/core";
import { ImageURL } from "~/utils/utils";
import classes from "./ImageCard.module.css";
import { useLoaderData } from "@remix-run/react";
// import img_url from '../../assets/fakeResults/img/20230516_northwest_corn_101B_sony_cropped_1120_0.jpeg';

interface ImageCardProps {
  imgURL: string;
  label: string;
  // confidence:number;
  prediction: number;
  latency: number;
}

export function ImageCard({
  imgURL,
  label,
  prediction,
  latency,
}: ImageCardProps) {
  const pipeId = useLoaderData().pipeid;
  // console.log('idx:', idx);
  return (
    <Card shadow="lg" radius="md" withBorder="true" p="">
      <Card.Section>
        {/* <Image src={icons.imgList[idx]} /> */}
        <Image src={ImageURL(pipeId, imgURL)} />
      </Card.Section>

      <Card.Section>
        {/* <Text className={classes.title}>
          Growth Stage {label}
        </Text> */}
        <Text className={classes.bodyText}>
          {/* {confidence.toFixed(2)} Confidence */}
          {/* Regression Value: {prediction.toFixed(2)} 
          Value: {prediction.toFixed(2)}*/}
          Label {label}
        </Text>
        <Text className={classes.bodyText}>
          Latency: {(latency * 1000).toFixed(2)}ms
        </Text>
      </Card.Section>
    </Card>
  );
}
