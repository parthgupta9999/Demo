import { Button, Group, SimpleGrid } from "@mantine/core";
import { Link } from "@remix-run/react";
import { ImageCheck } from "~/components/ImageCheckboxes/ImageCheck";
import icons from "~/components/ImageCheckboxes/icons";

// interface NewPipelineProps {
//     s: number;
// }

export function NewImage() {
  const mockdata = [
    { title: " ", image: icons.image1 },
    { title: " ", image: icons.image2 },
    { title: " ", image: icons.image3 },
    { title: " ", image: icons.image4 },
    { title: " ", image: icons.image5 },
    { title: " ", image: icons.image6 },
    { title: " ", image: icons.image7 },
    { title: " ", image: icons.image8 },
    { title: " ", image: icons.image9 },
    { title: " ", image: icons.image10 },
    { title: " ", image: icons.image11 },
    { title: " ", image: icons.image12 },
    { title: " ", image: icons.image13 },
    { title: " ", image: icons.image14 },
  ];
  const items = mockdata.map((item) => (
    <ImageCheck {...item} key={item.title} />
  ));

  return (
    // <div style={{ fontFamily: "system-ui, sans-serif", lineHeight: "1.8" }}>
    <>
      <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} mt="lg">
        {items}
      </SimpleGrid>
    </>
    // </div>
  );
}
