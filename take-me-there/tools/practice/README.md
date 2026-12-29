# Booking rehearsal

Everything here is made up: the businesses, the traveller, the card and the money. It runs on this computer only, with `PRACTICE=1 node tools/serve.js`, and is not part of the published site.

## What it does

1. An assistant asks for a booking. Nothing opens.
2. The approval page shows the place, date, time and people, and asks if a robot browser may fill in the form.
3. The robot stops before the last button. The page shows the place, date, total, and what cancelling costs: the payment, the refund with its deadline, and the cancellation fee.
4. Agreeing counts for that one summary. If the total or the terms change, or the offer runs out, the agreement is worth nothing and the page asks again. If the site shows another place, date, time or number of people, the robot stops.
5. You can stop until the last button is pressed. After that you can cancel, and you see the refund and the fee first.

Pressing a button twice does the thing once.

## The made-up cancellation policies

| Business | Payment | Cancel 24 hours or more before | Cancel later |
|---|---|---|---|
| Tea house, food market, museum at first | At the place | No fee | Fee of the full price |
| Cooking class, museum after it changes | At the place | Fee of the full price | Fee of the full price |
| Night walk | When you book | Half refunded, no extra fee | Nothing refunded, no extra fee |
| Kayak tour | When you book | Nothing refunded, no extra fee | Nothing refunded, no extra fee |

"Refund" is used only for money already paid, and "fee" only for money still to pay. One function, in `terms.js`, writes the words and works out the amounts.

Each business has a town, and its clock is the one that counts. "24 hours before" is 24 real hours, so it is an hour off on the clock when summer time starts or ends in between. The page also gives the same moments on this computer's clock when that differs. A time that has passed there, or that the clocks skip, is refused. Once it has started it can't be cancelled. The robot stops if a page gives two different last moments to cancel.

Tests, with no browser and no network: `node tools/tests/booking-terms.js`

## What it does not prove

**It does not prove that a person agreed.** The approval buttons are ordinary buttons. An assistant that controls the browser or the desktop can open the page and press them, and the server cannot tell the difference. So can an assistant that reads the link and can send requests from this computer. The assistant is told not to, but that is an instruction and not a lock.

What the design does do is narrower. The assistant's own tools have no way to agree. Other websites cannot press the buttons. An agreement cannot be used for a different summary.

A real version would need something the assistant cannot operate, such as a fingerprint or passkey check on a separate phone, which shows the place, total and terms on that phone. Even that depends on the person reading it. A passkey on the same computer is weaker if the assistant controls that computer.

Also missing: sign-in, a database (requests are lost when the server stops), real sites, and real payment companies and their refunds. A real business would have to say which time zone it means: here it is part of the made-up data.

## The Chrome extension

`tools/extension` works only at `http://localhost:4321`, on the practice pages. `/practice/form` is a made-up form with card, password, passport and hidden boxes for it to leave alone. It uses a fixed made-up name, email and phone. It guesses from labels, so a badly labelled box could fool it on a real site.
