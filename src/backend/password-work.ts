import { Worker } from "node:worker_threads";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { ApiError } from "./http.ts";
import { passwordPolicy } from "./password-policy.ts";
const require = createRequire(import.meta.url);
// Workers resolve reviewed, packaged JS/WASM dependencies; no native addon or
// network fetch occurs. The main HTTP thread never evaluates the hashing library.
const source = String.raw`
const {parentPort,workerData}=require('node:worker_threads');
const {randomBytes,timingSafeEqual}=require('node:crypto');
(async()=>{
  const password=Buffer.from(workerData.password);
  try {
    let result;
    if(workerData.kind==='bcrypt') {
      result=await require(workerData.library).compare(password.toString('utf8'),workerData.hash);
    } else {
      const {argon2id}=require(workerData.library);
      const options={password,memorySize:workerData.memory,iterations:workerData.iterations,parallelism:workerData.parallelism};
      if(workerData.kind==='hash') {
        result=await argon2id({...options,salt:randomBytes(16),hashLength:32,outputType:'encoded'});
      } else {
        const expected=Buffer.from(workerData.expected);
        const actual=Buffer.from(await argon2id({...options,salt:Buffer.from(workerData.salt),hashLength:expected.length,outputType:'binary'}));
        result=actual.length===expected.length&&timingSafeEqual(actual,expected);
        actual.fill(0);
      }
    }
    parentPort.postMessage({ok:true,result});
  } catch {parentPort.postMessage({ok:false});}
  finally {password.fill(0);workerData.password.fill(0);}
})();`;
type Work = {
  kind: "hash" | "verify" | "bcrypt";
  password: Buffer;
  hash?: string;
  memory?: number;
  iterations?: number;
  parallelism?: number;
  salt?: Buffer;
  expected?: Buffer;
};
type Job = {
  work: Work;
  resolve: (value: string | boolean) => void;
  reject: (error: Error) => void;
  expires: number;
  timer: ReturnType<typeof setTimeout>;
};
const waiting: Job[] = [];
let active = 0;
const unavailable = () =>
  new ApiError(
    503,
    "authentication_busy",
    "Authentication is busy. Please retry shortly.",
  );
export const passwordWorkStatus = () => ({
  active,
  queued: waiting.length,
  workers: passwordPolicy.workers,
  capacity: passwordPolicy.queue,
});
export function passwordWork(work: Work): Promise<string | boolean> {
  if (waiting.length >= passwordPolicy.queue) {
    work.password.fill(0);
    return Promise.reject(unavailable());
  }
  return new Promise((resolve, reject) => {
    const job: Job = {
      work,
      resolve,
      reject,
      expires: performance.now() + passwordPolicy.deadlineMs,
      timer: setTimeout(() => {
        const index = waiting.indexOf(job);
        if (index >= 0) {
          waiting.splice(index, 1);
          work.password.fill(0);
          reject(unavailable());
        }
      }, passwordPolicy.deadlineMs),
    };
    job.timer.unref();
    waiting.push(job);
    pump();
  });
}
function pump() {
  while (active < passwordPolicy.workers && waiting.length) {
    const job = waiting.shift()!;
    active++;
    clearTimeout(job.timer);
    void execute(job);
  }
}
async function execute(job: Job) {
  let worker: Worker | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let result: string | boolean | undefined;
  try {
    if (performance.now() >= job.expires) throw unavailable();
    worker = new Worker(source, {
      eval: true,
      execArgv: [],
      env: {},
      workerData: {
        ...job.work,
        library: require.resolve(
          job.work.kind === "bcrypt" ? "bcryptjs" : "hash-wasm",
        ),
      },
      resourceLimits: { maxOldGenerationSizeMb: 32, stackSizeMb: 4 },
    });
    job.work.password.fill(0);
    result = await new Promise<string | boolean>((resolve, reject) => {
      timeout = setTimeout(
        () => reject(unavailable()),
        Math.max(1, job.expires - performance.now()),
      );
      worker!.once("message", (message: unknown) => {
        if (
          message &&
          typeof message === "object" &&
          "ok" in message &&
          message.ok === true &&
          "result" in message &&
          (typeof message.result === "string" ||
            typeof message.result === "boolean")
        )
          resolve(message.result);
        else reject(unavailable());
      });
      worker!.once("error", () => reject(unavailable()));
      worker!.once("exit", () => reject(unavailable()));
    });
  } catch {
    result = undefined;
  } finally {
    if (timeout) clearTimeout(timeout);
    job.work.password.fill(0);
    // Do not release the slot until WASM memory has been reclaimed.
    if (worker) await worker.terminate().catch(() => {});
    active--;
    if (result === undefined) job.reject(unavailable());
    else job.resolve(result);
    pump();
  }
}
