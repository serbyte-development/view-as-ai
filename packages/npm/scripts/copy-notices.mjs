import { cp, mkdir } from "node:fs/promises";

const root = new URL("../../../", import.meta.url);
const dist = new URL("../dist/", import.meta.url);

await mkdir(new URL("licenses/", dist), { recursive: true });
await Promise.all([
  cp(new URL("LICENSE", root), new URL("LICENSE", dist)),
  cp(new URL("THIRD_PARTY_NOTICES.md", root), new URL("THIRD_PARTY_NOTICES.md", dist)),
  cp(new URL("licenses/openai-gpt-oss.txt", root), new URL("licenses/openai-gpt-oss.txt", dist)),
]);
