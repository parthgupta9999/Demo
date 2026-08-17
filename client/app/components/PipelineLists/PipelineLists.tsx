import { Link, useLoaderData } from "@remix-run/react";
import { useEffect, useState } from "react";
import {
  Table,
  ScrollArea,
  UnstyledButton,
  Group,
  Text,
  Center,
  TextInput,
  rem,
  keys,
  Button,
} from "@mantine/core";
import {
  IconSelector,
  IconChevronDown,
  IconChevronUp,
  IconSearch,
} from "@tabler/icons-react";
import classes from "./PipelineLists.module.css";
import { InlineStatesStepper } from "../StatesStepper/StatesStepper";
import axios from "axios";

export interface RowData {
  name?: string;
  type?: string;
  pid: string;
  field: string;
  task: string;
  status: string;
  steps: string[];
}

interface ThProps {
  children: React.ReactNode;
  reversed: boolean;
  sorted: boolean;
  onSort(): void;
}

function Th({ children, reversed, sorted, onSort }: ThProps) {
  const Icon = sorted
    ? reversed
      ? IconChevronUp
      : IconChevronDown
    : IconSelector;
  return (
    <Table.Th className={classes.th}>
      <UnstyledButton onClick={onSort} className={classes.control}>
        <Group justify="space-between">
          <Text fw={500} fz="sm">
            {children}
          </Text>
          <Center className={classes.icon}>
            <Icon style={{ width: rem(16), height: rem(16) }} stroke={1.5} />
          </Center>
        </Group>
      </UnstyledButton>
    </Table.Th>
  );
}

function filterData(data: RowData[], search: string) {
  const query = search.toLowerCase().trim();
  if (!data.length) {
    return data;
  }
  return data.filter((item) =>
    keys(data[0]).some((key) =>
      String(item[key] ?? "")
        .toLowerCase()
        .includes(query),
    ),
  );
}

function sortData(
  data: RowData[],
  payload: { sortBy: keyof RowData | null; reversed: boolean; search: string },
) {
  const { sortBy } = payload;

  if (!sortBy) {
    return filterData(data, payload.search);
  }

  return filterData(
    [...data].sort((a, b) => {
      const astr = String(a[sortBy] ?? "");
      const bstr = String(b[sortBy] ?? "");

      if (payload.reversed) {
        return bstr.localeCompare(astr);
      }

      return astr.localeCompare(bstr);
    }),
    payload.search,
  );
}

/*
 const data = [
        field: 'PlantVillage',
        task: "Plants Classification",
        status: 'Inferencing',
        step: '3',
    },
    {
        pid: '2',
        field: 'Soybeans',
        task: "Weed Detection",
        status: 'Training',
        step: '2',
    },
    {
        pid: '3',
        field: 'SouthEast_corn',
        task: "Defoliation Detection",
        status: 'Complete',
        step: '7',
    },
    {
        pid: '4',
        field: 'NorthWest_corn',
        task: "Growth Stage Detection",
        status: 'Complete',
        step: '5',
    }
];

*/

interface PipelineListsProps {
  pipes?: RowData[];
  objectDetection?: boolean;
}

export function PipelineLists({
  pipes = [],
  objectDetection = false,
}: PipelineListsProps) {
  //const data = []
  //const promise = await axios.get('http://localhost:11111/pipelines');
  //const data = promise.data

  const [search, setSearch] = useState("");
  const [data, setData] = useState<RowData[]>(pipes.filter(p => {
    if (objectDetection) {
      return p.type && p.type == "object-detection"
    }
    return !p.type || p.type === "object-classification"
  }));
  const [sortedData, setSortedData] = useState<RowData[]>([]);
  const [sortBy, setSortBy] = useState<keyof RowData | null>(null);
  const [reverseSortDirection, setReverseSortDirection] = useState(false);
  const [isObjectDetection, setIsObjectDetection] = useState<boolean>(objectDetection);

  useEffect(() => {
    setIsObjectDetection(objectDetection);
    setData(pipes.filter(p => {
      if (objectDetection) {
        return p.type && p.type == "object-detection"
      }
      return !p.type || p.type === "object-classification"
    }));
  }, [objectDetection, pipes]);

  useEffect(() => {
    setSortedData(data);
  }, [data]);

  //fetchAndSetData("/api/dashboard/list", setData);
  //fetchAndSetData("/api/dashboard/list", setSortedData);

  const setSorting = (field: keyof RowData) => {
    const reversed = field === sortBy ? !reverseSortDirection : false;
    setReverseSortDirection(reversed);
    setSortBy(field);
    setSortedData(sortData(data, { sortBy: field, reversed, search }));
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = event.currentTarget;
    setSearch(value);
    setSortedData(
      sortData(data, { sortBy, reversed: reverseSortDirection, search: value }),
    );
  };
  function findStep(parts) {
    var step = "";
    for (var i = 0; i < parts.length; i++) {
      if (parts[i][1] != 0) {
        step = parts[i][0];
      }
    }
    return step;
  }
  const rows = sortedData.map((row) => (
    <Table.Tr key={row.pid}>
      <Table.Td>{row.pid}</Table.Td>
      <Table.Td>{row.name}</Table.Td>
      <Table.Td>{row.field}</Table.Td>
      <Table.Td>{row.task}</Table.Td>
      <Table.Td>{findStep(row.steps)}</Table.Td>
      <Table.Td>
        <InlineStatesStepper parts={row.steps} pid={Number(row.pid)} />
      </Table.Td>

      <Table.Td>
        <Link
          to={
            objectDetection
              ? `/object-detection/image-annotator/${row.pid}`
              : `/pipeline/${row.pid}/overview`
          }
        >
          <Button
            variant="gradient"
            size="compact-sm"
            gradient={{ from: "blue", to: "cyan", deg: 123 }}
            autoContrast
          >
            Goto
          </Button>
        </Link>
      </Table.Td>
    </Table.Tr>
  ));

  return (
    <ScrollArea>
      <TextInput
        placeholder="Search by any field"
        mb="xs"
        mt="lg"
        leftSection={
          <IconSearch
            style={{ width: rem(16), height: rem(16) }}
            stroke={1.5}
          />
        }
        value={search}
        onChange={handleSearchChange}
      />
      <Table
        horizontalSpacing="md"
        verticalSpacing="xs"
        miw={700}
        layout="fixed"
      >
        <Table.Tbody>
          <Table.Tr>
            <Th
              sorted={sortBy === "pid"}
              reversed={reverseSortDirection}
              onSort={() => setSorting("pid")}
            >
              Job Id
            </Th>
            <Th
              sorted={sortBy === "name"}
              reversed={reverseSortDirection}
              onSort={() => setSorting("name")}
            >
              Name
            </Th>
            <Th
              sorted={sortBy === "field"}
              reversed={reverseSortDirection}
              onSort={() => setSorting("field")}
            >
              Dataset
            </Th>
            <Th
              sorted={sortBy === "task"}
              reversed={reverseSortDirection}
              onSort={() => setSorting("task")}
            >
              Task
            </Th>
            <Th
              sorted={sortBy === "status"}
              reversed={reverseSortDirection}
              onSort={() => setSorting("status")}
            >
              Stage
            </Th>
          </Table.Tr>
        </Table.Tbody>
        <Table.Tbody>
          {rows.length > 0 ? (
            rows
          ) : (
            <Table.Tr>
              {/* <Table.Td colSpan={Object.keys(data[0]).length}> */}
              <Table.Td colSpan={5}>
                <Text fw={500} ta="center">
                  Nothing found
                </Text>
              </Table.Td>
            </Table.Tr>
          )}
        </Table.Tbody>
      </Table>
    </ScrollArea>
  );
}
