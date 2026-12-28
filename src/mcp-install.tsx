import { useState } from "react";
import { Download } from "lucide-react";
import { tr } from "./i18n";
import { azurePackage, localSpec, stdioUrl } from "./stdio-spec";
import type { McpServer } from "./instance";

export function InstallServer({
  servers,
  change,
}: {
  servers: McpServer[];
  change: (items: McpServer[]) => void;
}) {
  const [azure, setAzure] = useState(true),
    [pkg, setPkg] = useState(""),
    [args, setArgs] = useState(""),
    [org, setOrg] = useState(""),
    [project, setProject] = useState(""),
    [variable, setVariable] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function install() {
    setBusy(true);
    setError("");
    try {
      const id = azure ? azurePackage : pkg.trim();
      const url = stdioUrl(
        azure
          ? { pkg: id, args: [org.trim()], project: project.trim() }
          : {
              pkg: id,
              args: args ? args.split("\n") : [],
              variable: variable.trim() || undefined,
            },
      );
      if (!localSpec(url) || url.length > 2048) throw Error();
      const res = await fetch("/mcp/install", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pkg: id }),
      });
      if (!res.ok) throw Error();
      const base = azure
        ? "azure-devops"
        : id.split("/").pop()!.split("@")[0].replace(/\./g, "-").slice(0, 34);
      let name = base,
        i = 2;
      while (servers.some((s) => s.name === name)) name = base + "-" + i++;
      change([...servers, { name, url, automatic: true, tools: [] }]);
    } catch {
      setError(
        tr("Could not install. Check the package version and settings."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mcpInstaller">
      <summary>
        <Download size={16} />
        {tr("Install on server")}
      </summary>
      <fieldset disabled={busy}>
        <select
          aria-label={tr("Package")}
          value={azure ? "azure" : "npm"}
          onChange={(e) => setAzure(e.target.value === "azure")}
        >
          <option value="azure">Microsoft Azure DevOps</option>
          <option value="npm">{tr("Other npm package")}</option>
        </select>
        {azure ? (
          <>
            <label>
              {tr("Organization")}
              <input
                placeholder="dev.azure.com / organization"
                value={org}
                onChange={(e) => setOrg(e.target.value)}
              />
            </label>
            <label>
              {tr("Default project")}
              <input
                value={project}
                onChange={(e) => setProject(e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            <label>
              {tr("Package")}
              <input
                placeholder="@scope/package@1.2.3"
                value={pkg}
                onChange={(e) => setPkg(e.target.value)}
              />
            </label>
            <label>
              {tr("Arguments, one per line")}
              <textarea
                value={args}
                onChange={(e) => setArgs(e.target.value)}
              />
            </label>
            <label>
              {tr("Token variable")}
              <input
                placeholder="SERVICE_API_KEY"
                value={variable}
                onChange={(e) => setVariable(e.target.value)}
              />
            </label>
          </>
        )}
        <small>
          {tr(
            "Only install trusted packages. They have network access. Enter secrets separately after installation and save changes.",
          )}
        </small>
        {error && <small role="alert">{error}</small>}
        <button type="button" className="mcpAdd" onClick={install}>
          {busy ? tr("Installing…") : tr("Install")}
        </button>
      </fieldset>
    </details>
  );
}
