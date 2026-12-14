import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import {
  createSolanaDevnet,
  createSolanaLocalnet,
  createSolanaMainnet,
  SolanaCluster,
} from '@wallet-ui/react-native-kit'

export class AppConfig {
  // The origin this project actually controls. It also serves
  // `/.well-known/assetlinks.json` with the release certificate, which is what
  // wallet apps check before they stop warning that the identity is unverified.
  // The old `https://realize.app` was a domain the project does not own.
  static identity: DappIdentity = {
    name: 'Realize',
    uri: 'https://realize-proxy.topmemberdidit.workers.dev',
  }
  static networks: SolanaCluster[] = [
    createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' }),
    createSolanaDevnet({ url: 'https://api.devnet.solana.com' }),
    createSolanaLocalnet({ url: 'http://localhost:8899' }),
  ]
}
