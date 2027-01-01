# Android builds

Run npm ci and npm run build on Node 24. Each mobile app uses its own package ID and local WebView storage. The app embeds the reviewed mobile HTML from dist/mobile in its APK. A WebView allows POST requests to the Factory login, logout and pocket-ai endpoints. For your own deployment replace the hostname in MainActivity.java, rebuild and review endpoint policies. Do not load untrusted or customer-edited HTML in the Android wrapper.

To run bash android/build.sh set absolute paths for SDK_TOOLS (Android build tools 35), ANDROID_JAR (platform 35 android.jar), ECJ (Eclipse compiler jar 3.38), STORE (single-key PKCS12 store), PASSFILE (local password file) and DEST (output directory). Use Java 21, bash and zip. Keep signing credentials outside version control. Each update needs a higher versionCode and the same signing key. Android 8+ and a current Android System WebView are required. Install via a trusted file manager. For iPhone and desktop use the hosted HTTPS web apps.

AI is optional. Configure GROQ_API_KEY on the server only. POCKET_MODEL and POCKET_VISION_MODEL override defaults. Never embed API keys in source or APKs. Users can sign in to Factory from the apps and explicitly submit inputs for AI assistance. The device keeps locally entered data even after account sign-out. Use Clear data on shared devices.
