// bun 버전을 적은 네 자리(.bun-version, Dockerfile의 두 FROM, package.json의 @types/bun)가 같은지 본다.
// Renovate는 넷을 한 PR로 올리지만(renovate.json "bun" 묶음) 손으로 한 곳만 고친 갈라짐은 다른 검사가 잡지 않는다.
import { expect, test } from "bun:test";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (name: string) => Bun.file(join(root, name)).text();

test("bun 버전을 적은 네 자리가 같다", async () => {
  const version = (await read(".bun-version")).trim();
  const froms = [...(await read("Dockerfile")).matchAll(/^FROM oven\/bun:([^-@\s]+)-/gm)].map((m) => m[1]);
  const pkg = JSON.parse(await read("package.json"));
  // FROM을 하나라도 못 읽으면 비교 대상이 줄어 통과할 수 있다. 두 줄을 모두 찾았는지 먼저 본다.
  expect(froms).toHaveLength(2);
  expect([...froms, pkg.devDependencies["@types/bun"]]).toEqual([version, version, version]);
});
