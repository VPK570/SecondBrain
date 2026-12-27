"use client";

import { useState } from "react";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { Button, Icon, IconButton, Sheet } from "@/components/retro";
import type { Task } from "@/lib/queries";
import { updateTask } from "@/lib/taskActions";
import { groupTasks } from "@/lib/taskList";
import { TaskRow, type TaskRowActions } from "./TaskRow";
import { useTaskFocus } from "./useTaskFocus";

type Status = "todo" | "in_progress" | "done";

const COLUMNS: { status: Status; title: string; empty: string }[] = [
  { status: "todo", title: "To do", empty: "Nothing waiting." },
  { status: "in_progress", title: "Doing", empty: "Nothing started." },
  { status: "done", title: "Done", empty: "Nothing finished yet." },
];
/** Finished tasks and very long columns stay short until you ask. */
const SHORT: Record<Status, number> = { todo: 50, in_progress: 50, done: 5 };

const statusOf = (task: Task): Status => (task.status === "done" || task.status === "in_progress" ? task.status : "todo");

export interface BoardProps {
  userId: string;
  tasks: Task[];
  actions: TaskRowActions;
}

/** Tasks by status: next to each other on a computer, below each other on a phone. */
export function Board({ userId, tasks, actions }: BoardProps) {
  const { finish } = useTaskFocus(userId);
  const [moving, setMoving] = useState<Task | null>(null);
  const [long, setLong] = useState<Partial<Record<Status, boolean>>>({});
  // The same order as on the Tasks page.
  const sorted = groupTasks(tasks, "date", { show: "all", priority: null }).reduce<Task[]>((all, group) => all.concat(group.tasks), []);

  function move(task: Task, status: Status) {
    if (statusOf(task) === status) return;
    if (status === "done") void finish(task);
    else void updateTask(userId, task, { status });
  }

  function onDragEnd({ draggableId, destination }: DropResult) {
    const task = tasks.find((row) => row.id === draggableId);
    if (task && destination) move(task, destination.droppableId as Status);
  }

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="grid gap-x-7 md:grid-cols-3">
        {COLUMNS.map(({ status, title, empty }) => {
          const all = sorted.filter((task) => statusOf(task) === status);
          const shown = long[status] ? all : all.slice(0, SHORT[status]);
          return (
            <section key={status} aria-label={title} className="pt-[18px]">
              <h2 className="flex items-baseline justify-between font-title text-section">
                {title}
                <span className="font-pixel text-pixel text-dim">{all.length}</span>
              </h2>
              <Droppable droppableId={status}>
                {(drop, { isDraggingOver }) => (
                  <div
                    ref={drop.innerRef}
                    {...drop.droppableProps}
                    className={`min-h-[56px] md:min-h-[200px] ${isDraggingOver ? "bg-panel" : ""}`}
                  >
                    {!all.length && !isDraggingOver && <p className="py-4 text-body-md text-dim">{empty}</p>}
                    {shown.map((task, index) => (
                      <Draggable key={task.id} draggableId={task.id} index={index}>
                        {(drag, { isDragging }) => (
                          <div
                            ref={drag.innerRef}
                            {...drag.draggableProps}
                            className={`flex items-center ${isDragging ? "pixel-box pixel-task bg-bg" : ""}`}
                          >
                            <div className="min-w-0 flex-1">
                              <TaskRow task={task} by="board" actions={actions} />
                            </div>
                            <IconButton
                              icon="more"
                              label={`Move ${task.title}`}
                              className="text-dim"
                              onClick={() => setMoving(task)}
                            />
                            <span
                              {...drag.dragHandleProps}
                              aria-label={`Drag ${task.title}`}
                              className="hidden h-11 w-9 shrink-0 cursor-grab place-items-center text-dim md:grid"
                            >
                              <Icon name="grip" size={20} />
                            </span>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {drop.placeholder}
                  </div>
                )}
              </Droppable>
              {all.length > shown.length && (
                <Button className="ml-[3px] mt-2" onClick={() => setLong({ ...long, [status]: true })}>
                  Show all {all.length}
                </Button>
              )}
            </section>
          );
        })}
      </div>

      <Sheet open={moving !== null} onClose={() => setMoving(null)} title="Move to">
        <p className="break-words text-[19px]">{moving?.title}</p>
        <div className="mx-[3px] mb-[3px] mt-4 flex flex-wrap gap-3">
          {COLUMNS.map(({ status, title }) => (
            <Button
              key={status}
              className="flex-1"
              variant={moving && statusOf(moving) === status ? "main" : "plain"}
              aria-pressed={moving ? statusOf(moving) === status : undefined}
              onClick={() => {
                if (moving) move(moving, status);
                setMoving(null);
              }}
            >
              {title}
            </Button>
          ))}
        </div>
      </Sheet>
    </DragDropContext>
  );
}
