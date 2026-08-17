import { useLoaderData, useNavigate } from "@remix-run/react";
import { Button, Stack, Card, Group } from "@mantine/core";
import { DropzoneButton } from "~/components/DropzoneButton/DropzoneButton";
import {
  useState,
  useCallback,
  useReducer,
  useEffect,
  createRef,
  useRef,
} from "react";
import { HeroSubTitle, HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { fetchAndReturnData, SubmitData, getC } from "~/utils/utils";
import { useCookies } from "react-cookie";
import { ClientOnly } from "remix-utils/client-only";
import { Formik } from "formik";
import { Systems } from "@tapis/tapis-typescript";
import { Systems as SystemsHooks } from "@tapis/tapisui-hooks";
import { SubmitWrapper } from "@tapis/tapisui-common";
import { FileListingTable } from "@tapis/tapisui-common";
import { Files as Hooks } from "@tapis/tapisui-hooks";
//import {
//  FileOpEventStatusEnum,
//  useFileOperations,
//} from "~/components/DropzoneButton/useFileOperations";
import {
  TextInput,
  Textarea,
  PasswordInput,
  Input,
  Checkbox,
  Switch,
  NumberInput,
  Slider,
  Select,
  RadioGroup,
  Chips,
  MultiSelect,
  SubmitButton,
} from "~/components/formik-mantine/index";

export default function transfer() {
  const pipeId = useLoaderData().pipeid;
  const navigate = useNavigate();
  const dropzone = createRef();
  const [cookie, setCookie] = useCookies(["token"]);

  return (
    <Stack>
      <Card>
        <HeroTitle title="Data Upload"></HeroTitle>
        <DropzoneButton prompt="Drag files here" />
      </Card>
    </Stack>
  );
}

export async function loader({ params }) {
  return params;
}
