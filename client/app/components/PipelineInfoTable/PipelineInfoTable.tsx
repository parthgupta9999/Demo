import { Card, Table } from "@mantine/core";
import { HeroSubSubTitle } from "../HeroTitle/HeroTitle";

interface PipelineInfoTableProps {
  pid: number;
}

export function PipelineInfoTable({ pid }: PipelineInfoTableProps) {
  const data = {
    1: {
      divName: "General Information",
      divData: {
        "Pipeline Id": pid,
        "Pipeline Create Time": "2024-06-9 12:00:00",
        "Preprocessing Status": "Done",
        "Training Status": "Done",
        "Inference Status": "Done",
        "Visualization Status": "Done",
      },
    },
    2: {
      divName: "Preprocessing Information",
      divData: {
        "Start Timestamp": "2024-06-9 12:05:01",
        "End Timestamp": "2024-06-9 12:11:13",
        Duration: "6 min 12 sec",
        "Processing Device": "NVIDIA A100 GPU",
        "Number of Processing Devices": "1",
        "Number of Input Images": "360",
        "Number of Output Images": "28,800",
        // "Input Image Dimension": "6000x8000",
        // "Output Image Dimension": "224x224",
      },
    },
    3: {
      divName: "Training Information",
      divData: {
        "Start Timestamp": "2024-06-9 12:05:05",
        "End Timestamp": "2024-06-9 12:15:57",
        Duration: "10 min 52 sec",
        "Processing Device": "NVIDIA A100 GPU",
        "Number of Processing Devices": "16",
        "Dataset Size": "28,800",
      },
    },
    4: {
      divName: "Inference Information",
      divData: {
        "Start Timestamp": "2024-06-9 12:17:23",
        "End Timestamp": "2024-06-9 12:17:50",
        Duration: "0 min 13 sec",
        "Processing Device": "NVIDIA A100 GPU",
        "Number of Processing Devices": "4",
        "Dataset Size": "2,880",
      },
    },
    5: {
      divName: "Visualization Information",
      divData: {
        "Start Timestamp": "2024-06-9 12:18:20",
        "End Timestamp": "2024-06-9 12:18:32",
        Duration: "0 min 12 sec",
        "Heatmap Generation Status": "Done",
        "Gallery Generation Status": "Done",
      },
    },
  };

  const rows = Object.entries(data).map(([key, value]) => (
    <div key={key}>
      <Card shadow="xs" padding="xs" radius="md" mt="xs" withBorder>
        <HeroSubSubTitle title={value.divName} />

        <Table>
          {Object.entries(value.divData).map(([key, value]) => (
            <Table.Tr key={key}>
              <Table.Th>{key}</Table.Th>
              <Table.Td>{value}</Table.Td>
            </Table.Tr>
          ))}
        </Table>
      </Card>
    </div>
  ));

  return (
    <Table.ScrollContainer minWidth={500} type="native">
      {rows}
    </Table.ScrollContainer>
  );
}
