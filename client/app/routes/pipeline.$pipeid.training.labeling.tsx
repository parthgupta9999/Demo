import React, { useState } from "react";
import { Button, Card, Group, Select, Stack } from "@mantine/core";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { HeroSubTitle, HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { PillsInput, Pill } from "@mantine/core"; // Import PillsInput and Pill from Mantine

export default function DemoPage() {
  const pipeId = useLoaderData().pipeid;
  const navigate = useNavigate();

  const [pills, setPills] = useState([]);

  const handleButtonClick = () => {
    console.log(pills);
    if (pills.length <= 1) {
      alert("Please add at least two class names before submitting.");
    } else {
      navigate(`/pipeline/${pipeId}/training/class`, { state: { pills } }); // Navigate to PillsPage with pills state
    }
  };

  return (
    <Stack>
      <HeroTitle title="Training Data Labeling" />

      {/* Select Dataset Card */}

      {/* List of Classes for Labeling Card */}
      <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
        <HeroSubTitle title="List of Classes for Labeling" />
        <Stack gap="xs">
          <PillsInput label="Class Names">
            <Pill.Group>
              {pills.map((pill, index) => (
                <Pill
                  key={index}
                  withRemoveButton
                  onRemove={() =>
                    setPills(pills.filter((item) => item !== pill))
                  }
                >
                  {pill}
                </Pill>
              ))}
              <PillsInput.Field
                placeholder="Enter new class here"
                onKeyDown={(event) => {
                  if (event.key === "Enter" && event.target.value.trim()) {
                    setPills([...pills, event.target.value.trim()]); // Add new pill
                    event.target.value = "";
                  }
                }}
              />
            </Pill.Group>
          </PillsInput>
        </Stack>
      </Card>

      {/* Submit Button */}
      <Group justify="flex-end" mt="md">
        <Button type="submit" onClick={handleButtonClick}>
          Submit
        </Button>
      </Group>
    </Stack>
  );
}

export async function loader({ params }) {
  return params;
}
