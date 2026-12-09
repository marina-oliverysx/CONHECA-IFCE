import { validateEnvironment } from "./config/env.js";

async function start() {
  try {
    const config = validateEnvironment(),
          { default: app } = await import("./app.js");
    app.listen(config.port, () => console.log(`Server is running on port ${config.port} (${config.nodeEnv}).`));
  } catch (error) {
    console.error("Server configuration error:", error instanceof Error ? error.message : "Unknown configuration error");
    process.exit(1);
  }
}

void start();