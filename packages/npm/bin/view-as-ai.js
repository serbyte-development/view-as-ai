#!/usr/bin/env node

import { main } from "../dist/cli.js";

process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exitCode = 0;
  else throw error;
});
process.exitCode = await main();
