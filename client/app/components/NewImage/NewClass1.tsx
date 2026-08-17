import { Button, Image, Text, Card, Group, SimpleGrid } from "@mantine/core";
import { Link } from "@remix-run/react";
import { useState } from "react";
import { ImageCheck } from "~/components/ImageCheckboxes/ImageCheck";
import icons from "~/components/ImageCheckboxes/icons";
import { getBaseURL } from "~/utils/utils";
// interface NewPipelineProps {
//     s: number;
// }

export function NewClass1(images: any, pipeid: string, token: string) {
  const [selected, setSelected] = useState<boolean[]>([]);
  const handleClick = (index: number) => {
    console.log("Clicked index", index);

    const newSelected = [...selected];
    newSelected[index] = !newSelected[index];
    setSelected(newSelected);
  };
  const pipe = images["pipeid"];
  const imagelist = images["images"];
  const items = imagelist.map((item: any, index: number) => (
    // <ImageCheck {...item} key={index} />
    <>
      <Card shadow="lg" radius="md" withBorder p="" key={index}>
        <Card.Section>
          <Image
            src={getBaseURL() + "/send_file/" + pipe + "/" + item + "/" + token}
            style={{
              borderColor: "rgba(255,0,0,0.5)",
              borderWidth: selected[index] ? "5px" : 0,
              borderRadius: "3px",
              borderStyle: "solid",
            }}
            onClick={() => handleClick(index)}
          />
        </Card.Section>

        {/* <Card.Section>
                    <Text>
                        {item}
                    </Text>
                </Card.Section> */}
      </Card>
    </>
  ));

  return (
    // <div style={{ fontFamily: "system-ui, sans-serif", lineHeight: "1.8" }}>
    <>
      <SimpleGrid cols={{ base: 1, sm: 2, md: 8 }} mt="lg">
        {items}
      </SimpleGrid>
    </>
    // </div>
  );
}
