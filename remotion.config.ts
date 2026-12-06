import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer(
  (process.env.REMOTION_GL as "swangle" | "angle" | "egl" | "swiftshader" | undefined) ||
    (process.platform === "linux" ? "swangle" : "angle")
);
