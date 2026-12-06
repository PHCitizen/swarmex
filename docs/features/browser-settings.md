# Browser Settings

Select **Open settings** to configure the completion provider and your Hedera testnet account. The API base URL and model are stored in the browser. By default the API key, testnet account ID, and testnet private key stay in the current page and are not restored on reload.

To restore all three credentials on reload, check **Remember credentials on this browser** and select **Save**. This stores them unencrypted in browser storage, where scripts running on this site or anyone with access to the browser profile can read them. Use only a trusted device and a dedicated testnet account.

To remove the stored credentials, uncheck the box and select **Save**. They remain usable on the current page but won't be restored on reload. Closing Settings without saving doesn't change the stored credentials.

Requesting a [CoinGecko wallet review](coingecko-agent.md) can save short notes in this browser independently of credential storage. The notes are keyed by a hash of the reviewer and selected account, not by a stored account ID. Clear this site's browser data to remove notes.

Under **Council Settings**, you can also edit **Tess memory (recommendation notes)** scoped to the selected testnet wallet. Switching wallets does not copy notes across, Tess only reads her own memory without write access, and Settings discloses that Tess's notes may be sent to the configured completion provider during an automatic meeting.
