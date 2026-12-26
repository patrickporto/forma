import { contextActions } from "./action-menu";
import { dismissDialog } from "./dialog-motion";
import { tr } from "./i18n";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Folder,
  Plus,
  Search,
  X,
  Trash2,
  ChevronRight,
  MessageSquare,
} from "lucide-react";
import { useScreenTransition } from "./motion";
import { modal, showError } from "./dialog";
export type Project = {
  id: string;
  name: string;
  description: string;
  instructions: string;
};
export function ProjectForm({
  item,
  close: onDismiss,
  save,
  remove,
}: {
  item: Partial<Project>;
  close: () => void;
  save: (values: Omit<Project, "id">) => Promise<void>;
  remove: () => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => dismissDialog(ref.current, onDismiss);
  const [pending, set] = useState(false);
  useLayoutEffect(() => {
    ref.current?.showModal();
    ref.current?.querySelector("input")?.focus();
  }, []);
  async function run(fn: () => Promise<void>) {
    set(true);
    try {
      await fn();
      close();
    } catch (e) {
      void showError(e);
      set(false);
    }
  }
  const title = item.id ? tr("Edit project") : tr("Create project");
  return (
    <dialog
      ref={ref}
      className="formaDialog projectForm"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !pending) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const values = new FormData(e.currentTarget);
          const read = (name: string) => String(values.get(name)).trim();
          if (read("name"))
            void run(() =>
              save({
                name: read("name"),
                description: read("description"),
                instructions: read("instructions"),
              }),
            );
        }}
      >
        <header>
          <h2>{title}</h2>
          <button
            type="button"
            onClick={close}
            disabled={pending}
            aria-label={tr("Close")}
          >
            <X />
          </button>
        </header>
        <label>
          {tr("Project name")}
          <input
            name="name"
            required
            pattern=".*\S.*"
            maxLength={100}
            defaultValue={item.name}
            placeholder={tr("E.g. RPG campaign")}
          />
        </label>
        <label>
          {tr("Description")}
          <textarea
            name="description"
            rows={2}
            maxLength={500}
            defaultValue={item.description}
            placeholder={tr("What do you want to build?")}
          />
        </label>
        <label>
          {tr("Project instructions")}
          <textarea
            name="instructions"
            rows={5}
            maxLength={6000}
            defaultValue={item.instructions}
            placeholder={tr("Define context, tone and response preferences.")}
          />
        </label>
        <p>
          {tr(
            "The description and instructions apply to every chat in this project.",
          )}
        </p>
        <footer>
          {item.id && (
            <button
              className="deleteProject"
              aria-label={tr("Delete project")}
              type="button"
              disabled={pending}
              onClick={async () => {
                if (
                  await modal({
                    title: tr("Delete project?"),
                    message: tr(
                      "Chats and files will stay outside the project. The description and instructions will be deleted.",
                    ),
                    action: tr("Delete project"),
                    danger: true,
                  })
                )
                  void run(remove);
              }}
            >
              <Trash2 />
            </button>
          )}
          <button type="button" disabled={pending} onClick={close}>
            {tr("Cancel")}
          </button>
          <button className="dark" disabled={pending}>
            {item.id ? tr("Save changes") : title}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
export function ProjectIndex({
  query,
  search,
  projects,
  counts,
  open,
  edit,
  create,
}: {
  query: string;
  search: (s: string) => void;
  projects: Project[];
  counts: Map<string, number>;
  open: (id: string) => void;
  edit: (item: Project) => void;
  create: () => void;
}) {
  const surface = useScreenTransition<HTMLElement>("projects");
  const results = projects.filter((p) =>
    (p.name + " " + p.description)
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <article ref={surface} className="projectIndex">
      <div className="projectHeading">
        <h1>{tr("Projects")}</h1>
        <button className="dark" onClick={create}>
          <Plus />
          {tr("New project")}
        </button>
      </div>
      {projects.length > 0 && (
        <label className="projectSearch">
          <Search />
          <input
            type="search"
            aria-label={tr("Search projects")}
            maxLength={300}
            placeholder={tr("Search projects")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      )}
      <div className="projectGrid">
        {results.map((p) => {
          const n = counts.get(p.id) || 0;
          return (
            <button
              key={p.id}
              {...contextActions(() => [
                { id: "open", label: tr("Open"), run: () => open(p.id) },
                { id: "edit", label: tr("Edit project"), run: () => edit(p) },
              ])}
              onClick={() => open(p.id)}
            >
              <Folder />
              <strong>{p.name}</strong>
              <span>{p.description}</span>
              <small>
                <MessageSquare />
                {n} {n === 1 ? tr("chat") : tr("chats")}
                <ChevronRight />
              </small>
            </button>
          );
        })}
      </div>
      {!projects.length ? (
        <section>
          <Folder />
          <h2>{tr("A space for every idea")}</h2>
          <p>
            {tr("Bring chats, files and instructions together in one project.")}
          </p>
          <button onClick={create}>
            <Plus />
            {tr("Create first project")}
          </button>
        </section>
      ) : (
        !results.length && <p>{tr("No projects found.")}</p>
      )}
    </article>
  );
}
