import { chromium } from "playwright";
import { createServer, request } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createStaticPreview } from "./preview-shared-hosting.mjs";
const phase = process.argv[2] ?? "before",
  dir = join(process.env.LOCALAPPDATA, "BlitzElements/foundation/phase24");
await mkdir(dir, { recursive: true });
const base = createStaticPreview();
const server = createServer((req, res) => {
  if (req.url?.startsWith("/api/v1/auth/session") && req.method === "GET") {
    const p = request(
      {
        hostname: "127.0.0.1",
        port: 8083,
        path: "/api/v1/auth/session",
        method: "GET",
        headers: {
          host: "localhost:3001",
          ...(req.headers.cookie ? { cookie: req.headers.cookie } : {}),
        },
      },
      (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      },
    );
    p.on("error", () => {
      res.writeHead(503);
      res.end("{}");
    });
    p.end();
  } else base.emit("request", req, res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const prod = "http://127.0.0.1:" + server.address().port;
const b = await chromium.launch();
const results = [];
try {
  for (const mode of process.argv.includes("--production-only")
    ? ["production"]
    : ["production", "development"])
    for (const mobile of [false, true]) {
      const c = await b.newContext({
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      });
      const page = await c.newPage();
      const cdp = await c.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: mobile ? 150 : 20,
        downloadThroughput: mobile ? 200000 : 1250000,
        uploadThroughput: mobile ? 100000 : 625000,
      });
      await cdp.send("Emulation.setCPUThrottlingRate", {
        rate: mobile ? 4 : 1,
      });
      await page.addInitScript(() => {
        window.__p24 = {
          lcp: 0,
          fcp: 0,
          cls: 0,
          shifts: [],
          long: [],
          events: [],
          ready: 0,
        };
        for (const type of [
          "largest-contentful-paint",
          "paint",
          "layout-shift",
          "longtask",
          "event",
        ])
          try {
            new PerformanceObserver((list) => {
              for (const e of list.getEntries()) {
                const v = window.__p24;
                if (type === "largest-contentful-paint") v.lcp = e.startTime;
                if (type === "paint" && e.name === "first-contentful-paint")
                  v.fcp = e.startTime;
                if (type === "layout-shift" && !e.hadRecentInput) {
                  v.cls += e.value;
                  v.shifts.push({
                    time: e.startTime,
                    value: e.value,
                    nodes: e.sources?.map((s) => ({
                      tag: s.node?.tagName,
                      class: s.node?.getAttribute?.("class"),
                      previous: s.previousRect,
                      current: s.currentRect,
                    })),
                  });
                }
                if (type === "longtask")
                  v.long.push({ start: e.startTime, duration: e.duration });
                if (type === "event" && e.interactionId)
                  v.events.push(e.duration);
              }
            }).observe({
              type,
              buffered: true,
              ...(type === "event" ? { durationThreshold: 16 } : {}),
            });
          } catch {}
        const watch = () => {
          const e = document.getElementById("blitz-app-loader");
          if (e && e.dataset.ready === "true" && !window.__p24.ready)
            window.__p24.ready = performance.now();
        };
        new MutationObserver(watch).observe(document, {
          subtree: true,
          attributes: true,
          childList: true,
        });
      });
      for (const cold of [true, false]) {
        await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
        if (cold) await cdp.send("Network.clearBrowserCache");
        const started = Date.now();
        await page.goto(
          (mode === "development" ? "http://localhost:3001" : prod) + "/",
          { waitUntil: "domcontentloaded", timeout: 120000 },
        );
        let timedOut = false;
        try {
          await page.waitForFunction(() => window.__p24?.ready > 0, undefined, {
            timeout: 60000,
          });
        } catch {
          timedOut = true;
        }
        await page.waitForTimeout(1600);
        const link = page.getByRole("button", {
          name: "Search the site",
          exact: true,
        });
        if (!timedOut && (await link.count())) {
          await link.click();
          await page.waitForTimeout(80);
          await page.keyboard.press("Escape");
        }
        const data = await page.evaluate(() => {
          const p = window.__p24,
            nav = performance.getEntriesByType("navigation")[0],
            r = performance.getEntriesByType("resource");
          const sum = (kind) =>
            r
              .filter((x) => {
                const path = new URL(x.name).pathname;
                return kind === "script"
                  ? (/\.(?:m?js|tsx?)$/.test(path) ||
                      /\/(?:@vite|@id|@fs|node_modules)\//.test(path)) &&
                      !/\.css$/.test(path)
                  : kind === "link"
                    ? /\.css$/.test(path)
                    : /\.(?:png|webp|avif|jpe?g|svg|ico)$/.test(path);
              })
              .reduce((a, x) => a + x.transferSize, 0);
          return {
            lcp: p.lcp,
            fcp: p.fcp,
            cls: p.cls,
            shifts: p.shifts,
            hydrated: p.ready,
            ttfb: nav.responseStart,
            documentBytes: nav.transferSize,
            observedBlockingMs: p.long
              .filter((x) => x.start >= p.fcp)
              .reduce((a, x) => a + Math.max(0, x.duration - 50), 0),
            longTasks: p.long.length,
            interactionMs: Math.max(0, ...p.events),
            jsBytes: sum("script"),
            cssBytes: sum("link"),
            imageBytes: sum("img"),
            resources: r.length,
            sessionRequests: r.filter((x) =>
              x.name.includes("/api/v1/auth/session"),
            ).length,
            pdfRequests: r.filter((x) => /\.pdf(?:$|\?)/i.test(x.name)).length,
            waterfall: r.map((x) => ({
              path: new URL(x.name).pathname,
              type: x.initiatorType,
              start: x.startTime,
              duration: x.duration,
              transfer: x.transferSize,
              decoded: x.decodedBodySize,
            })),
          };
        });
        const row = {
          phase,
          mode,
          profile: mobile ? "mobile-4x-1.6Mbps" : "desktop-10Mbps",
          cache: cold ? "cold" : "warm",
          elapsed: Date.now() - started,
          hydrationTimedOut: timedOut,
          ...data,
        };
        results.push(row);
        console.log(JSON.stringify({ ...row, waterfall: undefined }));
        await writeFile(
          join(dir, "performance-" + phase + ".json"),
          JSON.stringify(results, null, 2),
        );
      }
      await c.close();
    }
} finally {
  await b.close();
  await new Promise((r) => server.close(r));
}
