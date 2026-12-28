import { test, expect } from "bun:test";
import { localSpec, stdioUrl, azurePackage, packageId } from "./stdio-spec";
test("local packages require a pinned registry version", () => {
  for (const id of [
    "foo",
    "foo@latest",
    "file:/tmp/pkg",
    "--help@1.0.0",
    "@foo/../pkg@1.2.3",
    "https://example.org/pkg@1.2.3",
  ])
    expect(packageId.safeParse(id).success).toBe(false);
  const spec = {
    pkg: "@example/server@1.2.3",
    args: ["name with spaces", "--config"],
    variable: "API_KEY",
  };
  expect(localSpec(stdioUrl(spec))).toEqual(spec);
  expect(localSpec(stdioUrl({ ...spec, cli: true }))).toBeUndefined();
  expect(
    localSpec(stdioUrl({ ...spec, variable: "NODE_OPTIONS" })),
  ).toBeUndefined();
});
test("Azure CLI credentials are restricted to the official preset and one organization", () => {
  const spec = {
    pkg: azurePackage,
    args: ["example-org"],
    project: "project A",
    cli: true,
  };
  expect(localSpec(stdioUrl(spec))).toEqual(spec);
  for (const args of [["--help"], ["foo", "--other"], ["foo.bar"], []])
    expect(localSpec(stdioUrl({ ...spec, args }))).toBeUndefined();
});
