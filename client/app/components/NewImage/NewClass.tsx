import {
  Image,
  Text,
  Card,
  Group,
  Grid,
  ActionIcon,
  Pagination,
} from "@mantine/core";
import icons from "~/components/ImageCheckboxes/icons";
import { IconZoomIn, IconZoomOut } from "@tabler/icons-react";
import { useState } from "react";
import { getBaseURL } from "~/utils/utils";

export function NewClass1({
  selectedImages,
  setSelectedImages,
  activePage,
  setActivePage,
  images,
  pipeid,
  token,
  label,
  totalLabeledImages,
  setTotalLabeledImages,
}) {
  const [imageSize, setImageSize] = useState(100);

  const increaseImageSize = () => {
    setImageSize((prevSize) => Math.min(prevSize + 10, 200)); // Max image size
  };

  const decreaseImageSize = () => {
    setImageSize((prevSize) => Math.max(prevSize - 10, 100)); // Min image size
  };

  const itemsPerPage = Math.floor(1200 / imageSize) * 3; // Assuming the grid width is 1200px
  const totalPages = Math.ceil(images.length / itemsPerPage);
  const paginatedData = images.slice(
    (activePage - 1) * itemsPerPage,
    activePage * itemsPerPage,
  );

  // **Drag-and-Drop Handlers**
  const handleDragStart = (event, index) => {
    event.dataTransfer.setData("index", index);
  };

  const handleDrop = (event, destination) => {
    event.preventDefault();
    const draggedIndex = parseInt(event.dataTransfer.getData("index"));

    const newSelected = [...selectedImages];

    if (destination === "selected" && !newSelected[draggedIndex]) {
      newSelected[draggedIndex] = true;
      const draggedImage = images[draggedIndex];

      setTotalLabeledImages((prev) => {
        const updated = { ...prev };
        if (updated[label]) {
          if (!updated[label].includes(draggedImage)) {
            updated[label] = [...updated[label], draggedImage];
          }
        } else {
          updated[label] = [draggedImage];
        }
        return updated;
      });
    } else if (destination === "available" && newSelected[draggedIndex]) {
      newSelected[draggedIndex] = false;

      setTotalLabeledImages((prev) => {
        const updated = { ...prev };
        if (updated[label]) {
          const draggedImage = images[draggedIndex];
          updated[label] = updated[label].filter((img) => img !== draggedImage);
        }
        return updated;
      });
    }

    setSelectedImages(newSelected);
  };

  // **Grid for Available Images**
  const availableImages = paginatedData.map((item, index) => {
    const globalIndex = (activePage - 1) * itemsPerPage + index;
    if (selectedImages[globalIndex]) return null; // Do not show selected images in this section

    return (
      <Card key={index} shadow="lg" radius="md" withBorder>
        <Card.Section>
          <Image
            src={`${getBaseURL()}/send_file/${pipeid}/${item}/${token}`}
            style={{
              width: `${imageSize}px`,
              height: `${imageSize}px`,
              cursor: "grab",
            }}
            draggable="true"
            onDragStart={(event) => handleDragStart(event, globalIndex)}
          />
        </Card.Section>
      </Card>
    );
  });

  // **Grid for Selected Images**
  const selectedImagesGrid = images
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => selectedImages[index]) // Show only selected images
    .map(({ item, index }) => (
      <Card key={index} shadow="lg" radius="md" withBorder>
        <Card.Section>
          <Image
            src={
              "http://localhost:11111/send_file/" +
              pipeid +
              "/" +
              item +
              "/" +
              token
            }
            style={{
              width: `${imageSize}px`,
              height: `${imageSize}px`,
              cursor: "grab",
              border: "3px solid red",
            }}
            draggable="true"
            onDragStart={(event) => handleDragStart(event, index)}
          />
        </Card.Section>
      </Card>
    ));

  return (
    <>
      <Group align="center" mt="lg">
        <ActionIcon onClick={decreaseImageSize}>
          <IconZoomOut size={16} />
        </ActionIcon>
        <Text size="sm" weight={500} mx="md">
          {imageSize}px
        </Text>
        <ActionIcon onClick={increaseImageSize}>
          <IconZoomIn size={16} />
        </ActionIcon>
      </Group>

      <Text mt="lg" size="lg" weight={700}>
        Available Images:
      </Text>
      <div
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => handleDrop(event, "available")}
        style={{
          minHeight: "100px",
          border: "2px dashed gray",
          padding: "10px",
          marginBottom: "20px",
        }}
      >
        <Grid cols={{ base: 1, sm: 2, md: 4 }} mt="lg">
          {availableImages}
        </Grid>
      </div>

      {/* **Selected Images Section** (Always Visible) */}
      <Text mt="lg" size="lg" weight={700}>
        Selected Images:
      </Text>
      <div
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => handleDrop(event, "selected")}
        style={{
          minHeight: "100px",
          border: "2px dashed gray",
          padding: "10px",
          marginTop: "20px",
        }}
      >
        <Grid cols={{ base: 1, sm: 2, md: 4 }} mt="md">
          {selectedImagesGrid}
        </Grid>
      </div>
      <Group position="center" mt="lg">
        <Pagination
          page={activePage}
          onChange={setActivePage}
          total={totalPages}
        />
      </Group>
    </>
  );
}
