import { Suspense } from "react";
import { ProjectClient } from "@/components/ProjectClient";

/** /project?id=<id> */
export default function ProjectPage() {
  return (
    <Suspense>
      <ProjectClient />
    </Suspense>
  );
}
