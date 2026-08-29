"use client";

import Link from "next/link";
import { Folder, ArrowRight } from "lucide-react";
import { useProjects, type Project } from "@/lib/queries";

interface ProjectsListClientProps {
  userId: string;
  initialProjects: Project[];
}

export function ProjectsListClient({ userId, initialProjects }: ProjectsListClientProps) {
  const { projects } = useProjects(userId, initialProjects);
  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      <div className="flex items-center justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            Projects
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground">
            {projects.length} project{projects.length !== 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="surface-1 rounded-lg p-lg text-center">
          <Folder className="w-12 h-12 text-muted-foreground/30 mx-auto mb-md" />
          <p className="text-muted-foreground font-body-md text-body-md mb-sm">
            No projects yet. Create one from the sidebar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter">
          {projects.map((project) => (
            <Link
              key={project.id}
              href={`/projects/${project.id}`}
              className="surface-1 rounded-lg p-md card-hover cursor-pointer group flex flex-col"
            >
              <div className="flex items-center justify-between mb-sm">
                <Folder className="w-5 h-5 text-primary-container" />
                <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <h3 className="font-headline-md text-headline-md text-foreground font-medium mb-xs">
                {project.title}
              </h3>
              <p className="font-label-md text-label-md text-muted-foreground mt-auto">
                {project.status ?? ""} · {project.created_at ? new Date(project.created_at).toLocaleDateString() : ""}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
