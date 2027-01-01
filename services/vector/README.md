# Vector-Web

GitHub Pages serves the interface on /bromo/vector-web.html. The published host loads the Supabase Edge Function in edge.mjs over HTTPS. Local static copies keep the sample atlas. The local preview uses synthetic records, test roles and in-memory photos. Never expose the preview outside loopback.

## Local review

Use Node 22.17 or newer and Chrome. From the repository root run

```sh
npm ci --prefix services/vector --ignore-scripts
npm ci --prefix .github/qa --ignore-scripts
npm test --prefix services/vector
node .github/qa/vector.mjs
node services/vector/qa/preview.mjs
```

Use [the local reporting workspace](http://127.0.0.1:18666/bromo/vector-web.html#submit-observation). The fixture uses PGlite and the directory supplied with the map. Never run qa/baseline.sql against the hosted database.

## Access and deployment

Keep the private bromo_vector schema outside the Data API. Apply atlas.sql then roles.sql once after the private baseline, in a transaction. If observations already exist, stop and map ownership and consent first. The bucket vector-photos must remain private with direct client access denied. Keep project secrets in Supabase only.

Deploy edge.mjs and its imported modules as vector-api. The function accepts public aggregate reads and sign-in requests. It uses application-level authentication on private routes, requests the current user from Supabase Auth, checks the private registry and switches to the relevant database role for each transaction. Never deploy qa files. The Node adapter is for local testing and separate hosting only.

Use a confirmed email account. An administrator assigns a single user ID in bromo_vector.reporters or bromo_vector.reviewers. No membership is created by the browser. The Supabase Magic Link template must include `{{ .Token }}`. Check email delivery with an invited recipient before onboarding. Ensure retention, privacy notice, review criteria and publication rules are approved before collecting real-world observations.

The browser resizes the selected image to 1024 pixels and supplies a JPEG. The hosted function decodes and rewrites the pixels without the input metadata. The local Sharp adapter tests an alternate WebP encoding. Reporters see up to 30 recent reports. Reviewers see batches of 30, oldest first. Approving a report does not automatically publish it. Only explicitly released regional aggregates in bromo_vector.releases are visible on the public map.

## Release checks

Check authentication, cross-account isolation, review revocation, storage access, duplicate keys and stale decisions before enabling a release. Verify the deployed function source matches the reviewed revision. Inspect the Pages artifact and test an anonymous session. The local tests do not measure hosted latency, email delivery or the effectiveness of distributed rate limits. In-memory limits are per worker. Review provider limits and monitor usage before wider enrollment.

To pause intake, revoke reporting memberships and disable the hosted entry point. Revert the activation PR to restore the static example. Preserve the database and review log.
