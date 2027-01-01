# Vector-Web pilot

The standard GitHub Pages build keeps the existing demonstration. The private API, QA database and environment files are excluded from the Pages artifact. Apply the branches in order, from the atlas through the release checks.

## Local review

Use Node 22.17 or newer and Chrome. From the repository root, run the following.

```sh
npm ci --prefix services/vector --ignore-scripts
npm ci --prefix .github/qa --ignore-scripts
npm test --prefix services/vector
node .github/qa/vector.mjs
node services/vector/qa/preview.mjs
```

Open [the reporting workspace](http://127.0.0.1:18666/bromo/vector-web.html#submit-observation). Use synthetic notes and pictures. Each local role is shared between preview tabs. Restarting the preview clears records, photos and sessions. Leave the preview bound to loopback. Never expose its role selector to the network.

The fixture uses PostgreSQL in PGlite, a copy of the initial schema, and the administrative directory shipped with the map. Its identity and photo services are in memory. Never apply files under qa/ to a hosted database.

## Staging checklist

1. Verify the existing private schema, private vector-photos bucket, role privileges and restrictive policies on a separate staging project. Check for existing observations before adding mandatory ownership and consent fields. Stop for an ownership migration if the table contains records.
2. Apply atlas.sql followed by roles.sql in one transaction. Provision a dedicated NOINHERIT vector_api_login with membership in vector_gateway, without administrative privileges or BYPASSRLS. Verify the login can use SET LOCAL ROLE inside a transaction. Keep owner credentials out of the service.
3. Set VECTOR_DB_URL, VECTOR_PUBLISHABLE_KEY and VECTOR_STORAGE_SECRET in server secrets. Require verified TLS for Postgres. Restrict storage credentials to the backend and protect access to its environment. Configure invite-only email OTP with a code template. Assign reviewers through the private registry.
4. Serve the API behind HTTPS. Limit body size and timeouts, enforce per-client rate limits at the edge, and redact request bodies, URLs with identifiers and authorization headers from logs. The process limits apply to its socket peer and are shared behind a proxy. Validate origin and project allowlists against the intended staging environment. Use a dedicated trusted origin for any sensitive deployment.
5. Test two real invited accounts, expired sessions, revocation of reviewer access, image upload and cleanup, unauthenticated Storage denial, concurrent decisions and provider failures. Confirm retention, disclosure controls for small counts and the release process with the research lead.
6. Production reads only approved aggregate rows in bromo_vector.releases. Review does not automatically publish a record. Keep the release table empty until approval. The pilot shows the latest 30 submissions per reporter and up to 30 records per review status.
7. Only after release approval, call enableWorkspace on the generated Vector-Web HTML with an HTTPS endpoint ending in /vector-api. Confirm browser security policies, map results, network requests and rollback on staging. Rebuild without this step to restore the static demo.
