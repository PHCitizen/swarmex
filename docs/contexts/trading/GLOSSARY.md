# Trading

Trading evaluates news-driven trade proposals separately from the game's visible
gatherings and manually initiated token swaps.

## Language

**AI Council**:
A sequence of Scout, Analyst, Skeptic and Portfolio Manager roles that proposes
trades from supplied news and account information.
_Avoid_: Council Room

**Trade Proposal**:
The Portfolio Manager's suggested action and price conditions, not authorization
to submit an order.

**Risk Gate**:
The deterministic policy that accepts or rejects a **Trade Proposal** and sizes
an eligible order.

**Paper Order**:
A simulated limit order accepted by the **Risk Gate**, with no real broker
submission or movement of funds.

**Paper Fill**:
A simulated execution of a **Paper Order** against a supplied executable quote.

**Paper Account**:
A virtual cash balance, positions and order history used to measure a trading
strategy without moving real funds.

**Source Confirmation**:
A human's explicit attestation that they checked a news claim against its
original sources, separate from any **AI Council** opinion.

**Order Approval**:
A human's authorization of a particular risk-checked **Paper Order**, subject to
a fresh **Risk Gate** check before submission.
