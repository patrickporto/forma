import {
  MantineProvider,
  Tree,
  useTree,
  getTreeExpandedState,
  type TreeNodeData,
} from "@mantine/core";
import { Folder, FolderOpen, FileCode2 } from "lucide-react";
import { tr } from "./i18n";
export function fileTree(files: string[]) {
  const root: TreeNodeData[] = [];
  for (const file of files.sort()) {
    let level = root,
      path = "";
    const parts = file.split("/");
    for (const [i, label] of parts.entries()) {
      path += label;
      if (i === parts.length - 1) {
        level.push({ label, value: path });
        break;
      }
      path += "/";
      let dir = level.find((item) => item.value === path);
      if (!dir) {
        dir = { label, value: path, children: [] };
        level.push(dir);
      }
      level = dir.children!;
    }
  }
  return root;
}
export function SiteTree({
  paths,
  active,
  select,
}: {
  paths: string[];
  active: string;
  select: (path: string) => void;
}) {
  const data = fileTree(paths);
  const tree = useTree({
    initialExpandedState: getTreeExpandedState(data, "*"),
  });
  return (
    <MantineProvider withCssVariables={false} withGlobalClasses={false}>
      <Tree
        aria-label={tr("Files")}
        data={data}
        tree={tree}
        className="siteTree"
        renderNode={({ node, level, expanded, hasChildren, elementProps }) => (
          <div
            {...elementProps}
            style={{ paddingLeft: level * 12 }}
            data-current={node.value === active}
            onClick={(e) => {
              elementProps.onClick(e);
              if (!hasChildren) select(node.value);
            }}
          >
            {hasChildren ? (
              expanded ? (
                <FolderOpen />
              ) : (
                <Folder />
              )
            ) : (
              <FileCode2 />
            )}
            {node.label}
          </div>
        )}
      />
    </MantineProvider>
  );
}
