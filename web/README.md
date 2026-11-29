# Connect web pilot

The Nepal-wide mobile web pilot supports search, discovery across all seven provinces, shareable detail links, joining and leaving, creating plans, and viewing joined and hosted activities.

## Open locally

From the repository root, run `python3 -m http.server 8000 --directory web` and open [localhost:8000](http://localhost:8000). The app has no build step. Use a static HTTP(S) server with JavaScript MIME support for `.mjs`.

By default the app opens in Demo mode. Sample plans illustrate the flow. Joining, leaving, and creating a sample plan affect only this browser. A sample activity link can be opened in another browser. A plan created in Demo mode appears only in the browser where it was created.

## Connect the Firebase pilot

1. Register a Web App in the existing Connect Firebase project and put the Web SDK config object in `firebase-config.mjs`. Use a test project with the repository’s Firestore rules for integration testing. The config file is delivered to the browser. Keep Admin SDK keys, service accounts and server secrets out of it.
2. Serve the `web/` folder as the site's document root over HTTPS for review. Configure allowed domains and API key restrictions for the host as needed.
3. Use an existing email/password Connect account. In two separate browser sessions, publish a plan in one, open its link in the other, and verify join, leave, and the respective My plans views. Confirm that the same plan and membership appear on Android. Test against a non-production project before connecting the pilot to live data.

Live discovery currently requires sign-in under the existing Firestore rules. Use a public activity summary with explicitly selected fields to enable guest discovery before launch. Live discovery loads the 120 most recently created activities plus any joined or directly linked activities needed for the current view. New web plans include their selected province in the shared Android location field. Older plans stay visible in All Nepal and appear in a province filter when their location can be recognized. The web checks advertised guest capacity on join. Enforcing that capacity across both clients requires a backend rule change.

This first pass uses existing Firebase Auth and the Android activity and membership document shapes. Group chat and host updates stay in the existing Android flow. The Poon Hill photograph uses Connect's existing [photo credits](../docs/PHOTO_CREDITS.md).
