import { Select, TextInput } from "@mantine/core";
import classes from "./ContainedInput.module.css";

export function ContainedSSL() {
  return (
    <>
      <Select
        mt="md"
        comboboxProps={{ withinPortal: true }}
        data={["Fixmatch", "Mixmatch", "Adamatch"]}
        classNames={classes}
      />
    </>
  );
}
