import { useState } from "react";
export function PersonaMark({
  name,
  id,
  version,
}: {
  name: string;
  id?: string;
  version?: number;
}) {
  const [failed, fail] = useState("");
  const url =
    id && id !== "narrator" && version
      ? "/personas/" + id + "/photo/" + version
      : "";
  if (url && url !== failed)
    return (
      <img
        className="personaMark"
        src={url}
        loading="lazy"
        alt={name}
        onError={() => fail(url)}
      />
    );
  const words = name.trim().split(/\s+/);
  const initials = [words[0], ...(words.length > 1 ? [words.at(-1)!] : [])]
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  return (
    <b className="personaMark" title={name} aria-hidden="true">
      {initials}
    </b>
  );
}
