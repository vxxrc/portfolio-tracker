# Portfolio tracker

A phone-first page that shows a portfolio across Indian stocks, mutual funds, US stocks and crypto, with a ranked news brief.

- `index.html`: the page. It runs as a Claude artifact and reads its data from that artifact's private database, so opened on its own it only shows a sign-in message.
- `refresh/refresh.py`: fetches live prices and news (Yahoo Finance, AMFI, CoinDCX, CoinGecko, Google News).
- `refresh/build.py`: prepares the inputs and builds the data the page reads.
- `refresh/REFRESH.md`: the steps of the scheduled refresh.

Holdings and amounts are not stored here. The live page does not update from this repository: a change made here has to be published to it separately.
