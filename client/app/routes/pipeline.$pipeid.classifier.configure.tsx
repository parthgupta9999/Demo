import { useLoaderData, useNavigate } from "@remix-run/react";
import { json } from "@remix-run/node";
import type { LoaderFunctionArgs } from "@remix-run/node";
import { Button } from "@mantine/core";
import { IconArrowRight } from "@tabler/icons-react";

export async function loader({ params }: LoaderFunctionArgs) {
  const { pipeid } = params;
  return json({ pipeid });
}

export default function ClassifierConfigure() {
  const { pipeid } = useLoaderData() as { pipeid: string };
  const navigate = useNavigate();

  return (
    <div style={{ padding: "2rem", textAlign: "center" }}>
      <Button
        onClick={() => navigate(`/pipeline/${pipeid}/classifier/setup`)}
        rightSection={<IconArrowRight size={16} />}
        size="lg"
      >
        Start Classification Setup
      </Button>
    </div>
  );
}

