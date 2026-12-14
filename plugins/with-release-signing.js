/**
 * Sign release builds with the project's own key instead of the throwaway debug
 * keystore that every Gradle runner generates for itself.
 *
 * A debug-signed APK cannot be upgraded over another build signed by a
 * different debug key, so each CI run produced an install that had to be
 * uninstalled before the next one. With REALIZE_KEYSTORE set, the same key
 * signs every release, and versionCode alone decides upgrade order.
 *
 * The key material never enters the repo: the workflow writes the keystore from
 * a GitHub secret and exports the four variables below for the duration of the
 * build. Without them, local `expo run:android` builds keep using the debug key.
 */
const { withAppBuildGradle } = require('expo/config-plugins')

const RELEASE_SIGNING = `
        // Injected by plugins/with-release-signing.js.
        release {
            def keystorePath = System.getenv("REALIZE_KEYSTORE")
            if (keystorePath) {
                storeFile file(keystorePath)
                storePassword System.getenv("REALIZE_STORE_PASSWORD")
                keyAlias System.getenv("REALIZE_KEY_ALIAS")
                keyPassword System.getenv("REALIZE_KEY_PASSWORD")
            }
        }`

const USE_RELEASE_WHEN_PRESENT =
  'signingConfig System.getenv("REALIZE_KEYSTORE") ? signingConfigs.release : signingConfigs.debug'

/**
 * The whole transformation, kept pure so a test can run it against the Expo
 * template's build.gradle without an Android toolchain.
 */
function applyReleaseSigning(source) {
  if (source.includes('REALIZE_KEYSTORE')) return source

  const signingConfigs = /signingConfigs\s*\{/
  if (!signingConfigs.test(source)) {
    throw new Error('with-release-signing could not find signingConfigs in android/app/build.gradle')
  }
  let next = source.replace(signingConfigs, (match) => match + RELEASE_SIGNING)

  const debugSigning = /signingConfig\s+signingConfigs\.debug/g
  if (!debugSigning.test(next)) {
    throw new Error('with-release-signing could not find the debug signingConfig to replace')
  }
  next = next.replace(debugSigning, USE_RELEASE_WHEN_PRESENT)

  return next
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('with-release-signing expects a Groovy build.gradle')
    }
    cfg.modResults.contents = applyReleaseSigning(cfg.modResults.contents)
    return cfg
  })
}

module.exports.applyReleaseSigning = applyReleaseSigning
module.exports.USE_RELEASE_WHEN_PRESENT = USE_RELEASE_WHEN_PRESENT
