import os from "node:os";
import { Config } from "@remotion/cli/config";

const cpuCount =
  typeof os.availableParallelism === "function"
    ? os.availableParallelism()
    : os.cpus().length;

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setConcurrency(Math.min(4, Math.max(1, cpuCount)));
