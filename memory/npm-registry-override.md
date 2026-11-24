---
name: npm-registry-override
description: server/.npmrc pins to public npm; corporate SAP Artifactory proxy breaks installs in this repo
metadata:
  type: project
---

`server/.npmrc` contains `registry=https://registry.npmjs.org`.

The corporate default registry (`common.repositories.cloud.sap/artifactory/…`) returns 401 for this private project because credentials are expired/absent for the npm proxy. The `.npmrc` override is project-scoped (only affects the `server/` directory) and must stay committed.

**Why:** Any `npm install` in `server/` will fail with E401 without this file.
**How to apply:** Never delete `server/.npmrc`. If adding a `web/` package, add an identical `.npmrc` there too.
