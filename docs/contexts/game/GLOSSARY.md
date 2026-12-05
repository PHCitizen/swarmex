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

**News District**:
The avenue and building plots east of the main building where **News Outlet Buildings** appear during a browser session.

**News Outlet Building**:
A session-only building representing one **News Source**, labelled with its display name. The first **News Item** from a source creates it; later items reuse it.

**Delivery Vehicle**:
A news courier that drives from a **News Outlet Building** to the **Mailbox**, pauses to deliver, and returns to the same bay where it started.

**Mailbox**:
The main building's delivery point at the east entrance where **Delivery Vehicles** pause and the latest delivered headline is shown.
