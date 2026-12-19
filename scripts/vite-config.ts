import {
  defineConfig as viteConfig,
  type UserConfig,
  type PluginOption,
  type Plugin,
} from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

async function nativeStartPlugins(options: PluginOption): Promise<Plugin[]> {
  let removed = 0;
  async function flatten(option: PluginOption): Promise<Plugin[]> {
    const value = await option;
    if (!value) return [];
    if (Array.isArray(value))
      return (await Promise.all(value.map(flatten))).flat();
    // This installed Start hook loads config.root/.env even when envDir=false.
    // Runtime-only native secrets must not mix with the retained PHP reference.
    if (value.name === "tanstack-start-core:load-env") {
      removed++;
      return [];
    }
    return [value];
  }
  const plugins = await flatten(options);
  if (removed !== 1)
    throw Error(
      "Review framework environment-loader integration before startup/build.",
    );
  return plugins;
}

// Standard framework integration. Replaces the helper whose prerelease peer
// range excludes the patched Nitro RC and prevents reproducible installation.
export function defineConfig(options: {
  vite?: UserConfig;
  nitro?: false | { preset: string };
  tanstackStart?: Parameters<typeof tanstackStart>[0];
  envDefine?: boolean;
}) {
  return viteConfig(({ command }) => ({
    ...options.vite,
    resolve: {
      ...options.vite?.resolve,
      tsconfigPaths: true,
      dedupe: ["react", "react-dom", "@tanstack/react-router"],
    },
    plugins: [
      ...(options.vite?.plugins ?? []),
      process.env["BLITZ_LEGACY_PHP"] === "1"
        ? tanstackStart(options.tanstackStart)
        : nativeStartPlugins(tanstackStart(options.tanstackStart)),
      react(),
      tailwind(),
      ...(command === "build" && options.nitro !== false
        ? [nitro(options.nitro ?? { preset: "node-server" })]
        : []),
    ],
  }));
}
