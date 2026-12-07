# Market POS offline trading

## Owner decision — Option B

Module 2 must allow cash sales to be recorded while the venue internet is down. If a separate payment terminal can still independently confirm a card payment, MarketNexa can record the confirmed payment and its reference. When the terminal cannot confirm a payment, the operator must leave the card payment unconfirmed or take cash. MarketNexa does not authorise offline card payments under this decision.

Keep locally recorded sales visibly pending sync. On reconnection, reconcile and sync the sale, payment record and applicable stock effects without duplication. Surface incomplete or conflicting records for operator review.

This records design approval for offline trading behavior. Delivery sequencing remains open.

## Owner decision — Option A: full cash-up

Record opening float, cash sales, cash refunds, and cash added to or removed from the till. At market close, record the actual cash count, compare it with expected cash and capture an explanation for any variance. Reconcile card takings separately.

## Owner decision — Option A: cash-up approval

Stall staff can count the cash and submit the reconciliation for review. The Owner or an authorised manager reviews and finalises it, including when totals match.

## Owner decision — Option A: card settlement follow-up

The Owner or authorised manager may finalise the market cash-up while card payouts remain outstanding. Keep the outstanding settlements visible in MarketNexa for verification the next day. Compare the provider payout and fees with recorded card takings. If the payout has not arrived or cannot be matched, keep it outstanding for follow-up until verified.

## Owner decision — Option A: settlement entry and import

First release supports manual payout entry and provider settlement-file import. MarketNexa suggests matches between payouts, fees and recorded card takings for human review. Direct payment-provider connections are a later enhancement.
