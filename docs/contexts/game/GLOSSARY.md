# Game

The game depicts characters and their activities on a single floor of a building, plus a News District beside it.

## Language

**Agent**:
The AI counterpart that directs a **Character**.
_Avoid_: Character

**Character**:
The visible inhabitant directed by an **Agent**.
_Avoid_: Agent

**Treasury**:
The room containing the **Vault** and the **Frontdesk**.

**Vault**:
The secured part of the **Treasury** where gold bars are stored, behind the vault door.

**Frontdesk**:
The character desks outside the **Vault** but inside the **Treasury**.

**Council Room**:
The room where **Characters** gather for council discussions, with a round table and a chair for each character.

**Guard**:
The Treasury inhabitant who holds an offered token pending the user's approval and receives tokens returned by a **Courier**.

**Courier**:
A temporary inhabitant who carries an approved swap's token from the **Guard** to the **Swap Station**, waits for confirmation, and carries the received token back.

**Swap Station**:
The open-air area east of the Treasury's building, across the driveway, with a **Swap Machine** and confirmation seats.

**Swap Machine**:
The SAUCE token-exchange kiosk at the **Swap Station** where a **Courier** deposits an approved swap's input token.

**News District**:
The avenue and building plots east of the main building where **News Outlet Buildings** appear during a browser session.

**News Outlet Building**:
A session-only building representing one **News Source**, labelled with its display name. The first **News Item** from a source creates it; later items reuse it.

**Delivery Vehicle**:
A news courier that drives from a **News Outlet Building** to the **Mailbox**, pauses to deliver, and returns to the same bay where it started.

**Mailbox**:
The main building's delivery point at the east entrance. It holds unread **News Items** left by **Delivery Vehicles** and shows the latest delivered headline.

**News Reader**:
Mira, an independent inhabitant who collects news from the **Mailbox** and calls a **Council** when the news could materially affect crypto trading.

**News Reader Office**:
The **News Reader**’s room in the upper-right of the main building, with a desk for reviewing news and a bed for sleeping.

**Council**:
A gathering of council **Characters** and the **News Reader** to consider headlines she brings to their attention.

**Analyst**:
Orin, the **Council** member responsible for building a trade thesis from verified news and market evidence.

**Skeptic**:
Sable, the **Council** member responsible for challenging the trade thesis and blocking it when warranted.

**Portfolio Manager**:
Tess, the **Council** member responsible for weighing the **Analyst**’s thesis and the **Skeptic**’s objections against current holdings. The role recommends a market swap or no trade; it does not execute swaps.

**Risk Reviewer**:
Ward, the **Council** member who checks the **Portfolio Manager**’s swap recommendation against the user's review rules. A pass is not authorization to trade.

**Coin Park**:
The same-width compound north of the main building across a connecting road, featuring a circular park with central statues for BTC, ETH, and HBAR encircled by smaller statues for the selected account's token holdings.
