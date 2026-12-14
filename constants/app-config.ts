import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import {
  createSolanaDevnet,
  createSolanaLocalnet,
  createSolanaMainnet,
  SolanaCluster,
} from '@wallet-ui/react-native-kit'

export class AppConfig {
  // The wallet prints this origin in its approval sheet, so it is a page this
  // project owns — the repo the APK is built from — rather than a domain lent
  // for a demo. Mobile Wallet Adapter requires an absolute https URI.
  static identity: DappIdentity = { name: 'Realize', uri: 'https://github.com/topmember-build/realize' }
  static networks: SolanaCluster[] = [
    createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' }),
    createSolanaDevnet({ url: 'https://api.devnet.solana.com' }),
    createSolanaLocalnet({ url: 'http://localhost:8899' }),
  ]
}
