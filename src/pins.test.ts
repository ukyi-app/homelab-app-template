// bun 버전을 적은 네 자리(.bun-version, Dockerfile의 두 FROM, package.json의 @types/bun)가 같은지 본다.
import { expect, test } from "bun:test";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (name: string) => Bun.file(join(root, name)).text();

// BuildKit 파서(moby/buildkit frontend/dockerfile/parser)의 기본 이음 문자(\) 규칙대로 FROM의 이미지 참조를 뽑는다.
// - 명령의 첫 줄은 앞 공백을 지운다. 빈 줄과 # 줄(앞 공백 허용)은 건너뛴다.
// - 줄 끝 \ (뒤에 공백·탭이 와도 되고, 앞 글자가 \ 이면 이음이 아니다)를 지우고 다음 줄을 공백 없이 그대로 붙인다.
//   이어 붙는 줄은 앞 공백을 지우지 않는다. 그래서 이미지 이름 중간에서 이은 줄은 한 낱말이 된다.
// - 이어지는 중간의 빈 줄과 # 줄은 건너뛰고 이음을 계속한다.
// - 명령어는 대소문자를 가리지 않고, 이미지 앞의 -- 플래그는 건너뛴다. 따옴표 안에 공백이 든 플래그 값은 다루지 않는다.
// escape 지시어로 이음 문자를 바꾸는 Dockerfile은 다루지 않는다.
const continuation = /([^\\])\\[ \t]*$|^\\[ \t]*$/;
const isSkipped = (line: string) => line.trim() === "" || line.trimStart().startsWith("#");

function fromImages(dockerfile: string): string[] {
  const lines = dockerfile.split("\n").map((l) => l.replace(/\r+$/, ""));
  const instructions: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (isSkipped(lines[i])) continue;
    const first = lines[i].trimStart();
    let ended = !continuation.test(first);
    let joined = first.replace(continuation, "$1");
    while (!ended && ++i < lines.length) {
      if (isSkipped(lines[i])) continue;
      ended = !continuation.test(lines[i]);
      joined += lines[i].replace(continuation, "$1");
    }
    instructions.push(joined);
  }
  return instructions.flatMap((ins) => {
    const [cmd, ...args] = ins.trim().split(/[\t\v\f\r ]+/);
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
