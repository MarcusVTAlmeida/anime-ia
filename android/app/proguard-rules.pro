# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# O build de release usa R8/minify (enableProguardInReleaseBuilds = true).
# Mantém classes acessadas por reflexão pelo React Native, Firebase, Notifee e
# módulos nativos usados pelo app.
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keep class com.animeia.** { *; }
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.google.firebase.** { *; }
-keep class io.invertase.firebase.** { *; }
-keep class app.notifee.** { *; }
-dontwarn com.facebook.**

# Google Mobile Ads / UMP (consentimento)
-keep class com.google.android.gms.internal.consent_sdk.** { *; }
-keep class com.google.android.gms.ads.** { *; }
