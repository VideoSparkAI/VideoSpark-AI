# VideoSpark Admin Android App

Private Android WebView application for https://videospark-ai.vercel.app/admin.html.

- Separate Android application ID: ai.videospark.admin
- Login is enforced by the server; only the configured admin email is allowed.
- No service-role key or admin token is embedded in the APK.
- Requires the website's Supabase Auth email provider and server environment variables to be configured before login works.

Build locally with Android SDK 35 and Java 17:
    gradle assembleDebug

The debug APK is generated at app/build/outputs/apk/debug/app-debug.apk.
