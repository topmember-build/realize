const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

// The Cloudflare Worker in server/ has its own node_modules and is never imported
// by the app. Keep Metro out of it so haste cannot see duplicate packages.
config.resolver.blockList = [/[\\/]server[\\/].*/]

module.exports = config
