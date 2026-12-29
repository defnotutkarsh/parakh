/** Turns the recorded frames (uneven timing) into steady 30 fps clips. Runs after record-demo.mjs. */
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

for (const name of process.argv.slice(2)) {
  const dir = `out/demo-raw/${name}/`;
  const { frames, events } = JSON.parse(readFileSync(`${dir}events.json`, "utf8"));
  const start = frames[0][1];
  const steady = [];
  const count = Math.ceil(((frames.at(-1)[1] - start) / 1000 + 1) * 30);
  for (let f = 0, i = 0; f < count; f += 1) {
    while (i + 1 < frames.length && frames[i + 1][1] <= start + (f / 30) * 1000) i += 1;
    steady.push(`file 'frames/${frames[i][0]}'\nduration ${1 / 30}`);
  }
  writeFileSync(`${dir}list.txt`, steady.join("\n"));
  execFileSync("nice", ["ffmpeg", "-v", "error", "-r", "30", "-f", "concat", "-i", `${dir}list.txt`, "-vf", "format=yuv420p",
    "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-g", "15", "-threads", "6", "-movflags", "+faststart", "-y", `public/demo/${name}.mp4`], { stdio: "inherit" });
  const at = (ms) => Number(((ms - start) / 1000).toFixed(3));
  writeFileSync(`public/demo/${name}.json`, `${JSON.stringify(events.filter((e) => e.at).map((e) => ({ ...e, at: at(e.at), ...(e.end ? { end: at(e.end) } : {}) })), null, 1)}\n`);
  for (const f of readdirSync(dir)) if (f.startsWith("asha-")) copyFileSync(dir + f, `public/demo/voice/${f}`);
}
