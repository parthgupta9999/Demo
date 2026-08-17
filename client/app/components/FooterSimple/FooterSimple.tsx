import { Container, Group, Anchor } from "@mantine/core";
import { MantineLogo } from "@mantinex/mantine-logo";
import classes from "./FooterSimple.module.css";
import icicleIcon from "../../assets/icicleIcon.jpg";

const links = [
  { link: "/help", label: "Help" },
  { link: "/contact-us", label: "Contact Us" },
];

export function FooterSimple() {
  const items = links.map((link) => (
    <Anchor<"a">
      c="dimmed"
      key={link.label}
      href={link.link}
      onClick={(event) => event.preventDefault()}
      size="sm"
    >
      {link.label}
    </Anchor>
  ));

  return (
    <div className={classes.footer}>
      <Container className={classes.inner}>
        {/* <MantineLogo size={28} />
         */}
        <img
          src={icicleIcon}
          alt="icicle"
          className={classes.icicleIcon}
          style={{ height: "50px" }}
        />

        <Group className={classes.links}>{items}</Group>
      </Container>
    </div>
  );
}
