import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("rust")
}

val tauriProperties = Properties().apply {
    val propFile = file("tauri.properties")
    if (propFile.exists()) {
        propFile.inputStream().use { load(it) }
    }
}

// Signature des APK de release : keystore.properties (non versionné), écrit
// par la CI à partir des secrets, ou créé à la main (voir docs/developpement.md)
val keystoreProperties = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    compileSdk = 37
    if (keystoreProperties.containsKey("storeFile")) {
        signingConfigs {
            create("release") {
                storeFile = file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
                // Toutes les signatures : certains installateurs (MIUI…) refusent
                // une APK signée seulement en v2
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }
    namespace = "fr.coopmaths.mathalea"
    // NDK de la compilation Rust (NDK_HOME, fixé par Tauri et la CI) : AGP s'en
    // sert pour retirer les symboles des .so empaquetés et pour les joindre à
    // l'AAB (sans lui, il empaquetterait les .so tels quels). Sa version aussi :
    // AGP ignore un ndkPath qui n'a pas la version attendue (CXX1100)
    System.getenv("NDK_HOME")?.let { ndk ->
        ndkPath = ndk
        file("$ndk/source.properties").takeIf { it.exists() }?.readLines()
            ?.firstOrNull { it.startsWith("Pkg.Revision") }
            ?.substringAfter("=")?.trim()?.let { ndkVersion = it }
    }
    // Bibliothèques natives compressées, extraites à l'installation (mode
    // classique, le mieux accepté par les installateurs des constructeurs) :
    // l'APK est aussi plus légère à télécharger
    packaging {
        jniLibs.useLegacyPackaging = true
    }
    defaultConfig {
        manifestPlaceholders["usesCleartextTraffic"] = "false"
        applicationId = "fr.coopmaths.mathalea"
        minSdk = 24
        targetSdk = 37
        versionCode = tauriProperties.getProperty("tauri.android.versionCode", "1").toInt()
        versionName = tauriProperties.getProperty("tauri.android.versionName", "1.0")
    }
    buildTypes {
        getByName("debug") {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            isDebuggable = true
            isJniDebuggable = true
            isMinifyEnabled = false
        }
        getByName("release") {
            if (keystoreProperties.containsKey("storeFile")) signingConfig = signingConfigs.getByName("release")
            // Table des symboles du code natif (bibliothèque Rust) jointe à l'AAB
            // (BUNDLE-METADATA) : la Play Console nomme les fonctions d'un
            // plantage. Les .so installés restent sans symboles (même taille).
            // La compilation Rust les garde pour cela (BuildTask.kt).
            ndk { debugSymbolLevel = "SYMBOL_TABLE" }
            optimization {
               enable = true
            }
            proguardFiles(
                *fileTree(".") {
                  include("**/*.pro")
                  exclude("build/**")
                }.files.toTypedArray()
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    buildFeatures {
        buildConfig = true
    }
}

// Symboles natifs gardés seulement en debug. Le gabarit de Tauri mettait
// packaging { jniLibs.keepDebugSymbols… } dans le bloc debug : en Kotlin, il
// s'appliquait à tout android, release comprise, et Gradle ne dépouillait plus
// les .so de la release ni n'en extrayait les symboles pour l'AAB (ticket #6)
androidComponents {
    onVariants(selector().withBuildType("debug")) { variante ->
        variante.packaging.jniLibs.keepDebugSymbols.addAll(
            listOf("*/arm64-v8a/*.so", "*/armeabi-v7a/*.so", "*/x86/*.so", "*/x86_64/*.so")
        )
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_1_8
    }
}

rust {
    rootDirRel = "../../../"
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.lifecycle:lifecycle-process:2.10.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.1.4")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.0")
}

apply(from = file("tauri.build.gradle.kts"))
