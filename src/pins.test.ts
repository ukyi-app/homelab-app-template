// bun 버전을 적은 네 자리(.bun-version, Dockerfile의 두 FROM, package.json의 @types/bun)가 같은지 본다.
import { expect, test } from "bun:test";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (name: string) => Bun.file(join(root, name)).text();

// Docker가 Dockerfile을 읽는 규칙대로 FROM의 이미지 참조를 뽑는다.
// 명령어는 대소문자를 가리지 않고, 줄 끝 \ 는 다음 줄로 이어지며, 빈 줄과 # 로 시작하는 줄은 건너뛴다(이어진 줄 사이에서도).
// escape 지시어로 이음 문자를 바꾸는 Dockerfile은 다루지 않는다.
function fromImages(dockerfile: string): string[] {
  const instructions: string[] = [];
  let pending = "";
  for (const raw of dockerfile.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    if (line.endsWith("\\")) {
      pending += `${line.slice(0, -1)} `;
      continue;
    }
    instructions.push(pending + line);
    pending = "";
  }
  if (pending) instructions.push(pending);
  return instructions.flatMap((ins) => {
    const [cmd, ...args] = ins.split(/\s+/).filter(Boolean);
    if (cmd?.toUpperCase() !== "FROM") return [];
    const image = args.find((a) => !a.startsWith("--"));
    return image ? [image] : [];
  });
}

test("bun 버전을 적은 네 자리가 같다", async () => {
  const version = (await read(".bun-version")).trim();
  // 단계 이름을 잇는 FROM(예: FROM deps AS test)은 bun 이미지가 아니라 빠진다. 태그는 "<버전>-<변형>" 꼴이다.
  const froms = fromImages(await read("Dockerfile"))
    .map((image) => /^oven\/bun:([^-@]+)-/.exec(image)?.[1])
    .filter((v): v is string => v !== undefined);
  const pkg = JSON.parse(await read("package.json"));
  // FROM을 하나라도 못 읽으면 비교 대상이 줄어 통과할 수 있다. 두 줄을 모두 찾았는지 먼저 본다.
  expect(froms).toHaveLength(2);
  expect([...froms, pkg.devDependencies["@types/bun"]]).toEqual([version, version, version]);
});
