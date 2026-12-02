plugins {
    id("com.android.application")
}

android {
    namespace = "com.brogpt.chess"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.brogpt.chess"
        minSdk = 26
        targetSdk = 34 // 35+ forces edge-to-edge, which would put the web UI under the status bar
        versionCode = 1
        versionName = "1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
}
