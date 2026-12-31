# Shohojay — keep the WebView bridge and app entry points
-keep class com.shohojay.app.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn android.**
