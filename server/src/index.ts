import { loadConfig } from './config.js';
import { createApp } from './app.js';

const config = loadConfig();

createApp(config)
  .then((app) => {
    app.listen(config.port, () => {
      console.log(`[Server] Listening on http://localhost:${config.port}`);
      console.log(`[Server] Data dir: ${config.dataDir}`);
      console.log(`[Server] CORS origin: ${config.corsOrigin}`);
    });
  })
  .catch((err) => {
    console.error('[Server] Failed to start:', err);
    process.exit(1);
  });
