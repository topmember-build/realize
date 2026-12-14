import { describe, expect, it } from 'vitest'
import plugin from './with-release-signing'

const { applyReleaseSigning, USE_RELEASE_WHEN_PRESENT } = plugin as unknown as {
  applyReleaseSigning: (source: string) => string
  USE_RELEASE_WHEN_PRESENT: string
}

// The signing and buildType blocks of expo's android/app/build.gradle template,
// which is what prebuild writes on every CI run.
const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`

describe('applyReleaseSigning', () => {
  it('adds a release config that reads the key from the environment', () => {
    const out = applyReleaseSigning(TEMPLATE)

    expect(out).toContain('signingConfigs {')
    expect(out).toContain('release {')
    expect(out).toContain('storeFile file(keystorePath)')
    expect(out).toContain('System.getenv("REALIZE_STORE_PASSWORD")')
    expect(out).toContain('System.getenv("REALIZE_KEY_ALIAS")')
    expect(out).toContain('System.getenv("REALIZE_KEY_PASSWORD")')
  })

  it('signs with the release key when one is present and the debug key otherwise', () => {
    const out = applyReleaseSigning(TEMPLATE)

    expect(out).toContain(USE_RELEASE_WHEN_PRESENT)
    expect(out).not.toMatch(/signingConfig\s+signingConfigs\.debug/)
  })

  it('never injects the block twice, so a re-run is safe', () => {
    const once = applyReleaseSigning(TEMPLATE)
    expect(applyReleaseSigning(once)).toBe(once)
  })

  it('refuses a build.gradle it does not understand instead of shipping an unsigned release', () => {
    expect(() => applyReleaseSigning('android {\n}\n')).toThrow(/could not find signingConfigs/)
    expect(() =>
      applyReleaseSigning('android {\n  signingConfigs {\n  }\n  buildTypes {\n    release { }\n  }\n}\n'),
    ).toThrow(/could not find the debug signingConfig/)
  })
})
