import { Stepper, rem } from "@mantine/core";
import classes from "./StatesStepper.module.css";
import inlineClasses from "./InlineStatesStepper.module.css";

interface StatesStepperProps {
  parts: string[];
}

export function StatesStepper({ parts }: StatesStepperProps) {
  var step = 0;
  console.log(parts);
  const composed = parts.map((part, i) => (
    <Stepper.Step
      label={part[0]}
      description={part[0]}
      loading={part[1] > 0 && part[1] < 100}
    />
  ));
  for (var i = 0; i < parts.length; i++) {
    if (parts[i][1] != 0) {
      step = i;
    }
    if (parts.length == 1 && parts[0][1] == 100) {
      step = 1;
    }
  }

  return (
    <Stepper classNames={classes} active={step} orientation={"vertical"}>
      {composed}
    </Stepper>
  );
}

export function InlineStatesStepper({ parts }: StatesStepperProps) {
  var step = 0;
  console.log(parts);
  const composed = parts.map((part, i) => (
    <Stepper.Step
      label={part[0]}
      description={part[0]}
      loading={part[1] > 0 && part[1] < 100}
    />
  ));
  for (var i = 0; i < parts.length; i++) {
    if (parts[i][1] != 0) {
      step = i;
    }
    if (parts.length == 1 && parts[0][1] == 100) {
      step = 1;
    }
  }

  return (
    <Stepper
      classNames={inlineClasses}
      active={step}
      orientation={"horizontal"}
      size="xs"
      iconSize="22"
      styles={{
        stepBody: { display: "none" },
        step: {
          padding: 0,
        },
        separator: {
          marginLeft: rem(-2),
          marginRight: rem(-2),
          height: rem(2),
        },
      }}
    >
      {composed}
    </Stepper>
  );
}
