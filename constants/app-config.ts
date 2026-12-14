import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import {
  createSolanaDevnet,
  createSolanaLocalnet,
  createSolanaMainnet,
  SolanaCluster,
} from '@wallet-ui/react-native-kit'

export class AppConfig {
  // v1.0.5's value, restored after v1.0.7's path-bearing github.com URL shipped
  // alongside a connect crash on a Nokia 2.3. Change it alone, after connect is
  // proven again, so a wallet failure can never be confused with this URI.
  static identity: DappIdentity = { name: 'Realize', uri: 'https://realize.app' }
  static networks: SolanaCluster[] = [
    createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' }),
    createSolanaDevnet({ url: 'https://api.devnet.solana.com' }),
    createSolanaLocalnet({ url: 'http://localhost:8899' }),
  ]
}
