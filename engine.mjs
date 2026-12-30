// The portfolio runtime executes an isolated DOM fixture. Remote Playwright
// is a separate execution mode, never represented by these local records.
export const MODES = Object.freeze(["normal", "drift", "flaky", "bug"]);
export const MAX_ATTEMPTS = 3;
export function classify(attempts) {
  if (!attempts.length || attempts.some(a => !["passed", "failed", "aborted"].includes(a.status))) throw new Error("Invalid attempt history");
  const last = attempts.at(-1);
  return last.status === "aborted" ? "Aborted" : last.status === "passed" ? (attempts.length === 1 ? "Passed" : "Flaky") : "Failed";
}
export async function runScenario(mode, execute, progress = () => {}) {
  if (!MODES.includes(mode)) throw new Error("Unknown scenario");
  const attempts = [];
  for (let number = 1; number <= MAX_ATTEMPTS; number++) {
    progress(number);
    const started = performance.now();
    let evidence;
    try { evidence = await execute(mode, number); }
    catch (error) { evidence = {status:"aborted", steps:[], message:String(error.message || error)}; }
    const attempt = {...evidence, number, duration:Math.round(performance.now()-started)};
    attempts.push(attempt);
    if (attempt.status !== "failed") break;
  }
  return {mode, status:classify(attempts), attempts, healed:attempts.some(a => a.healed), timestamp:new Date().toISOString()};
}
export function summarize(results) {
  const counts = {Passed:0, Flaky:0, Failed:0, Aborted:0};
  for (const result of results) if (Object.hasOwn(counts,result.status)) counts[result.status]++;
  return counts;
}
