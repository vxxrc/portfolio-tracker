# Portfolio tracker

A phone-first page that shows a portfolio across Indian stocks, mutual funds, US stocks and crypto, with a ranked news brief.

- `docs/`: the website, served by GitHub Pages. `docs/data.json` holds the holdings, prices and news, encrypted. Without the username and password it is unreadable.
- `refresh/refresh.py`: fetches prices and news. `refresh/build.py`: builds the data the page reads. `refresh/encrypt.mjs`: encrypts that data for the website.
- `refresh/REFRESH.md`: the steps of the scheduled refresh.
- `claude-page/index.html`: the original page, a Claude artifact where holdings are added and edited.

How the lock works: the sign-in is set on a separate private page, which makes an RSA-3072 key pair in the browser and encrypts the private key with the username and password (PBKDF2-SHA-256, 1.5 million rounds, then AES-256-GCM). The refresh job only ever has the public key, so it can write new data but not read the old. The password is not stored anywhere.

This repository is public. Never commit unencrypted holdings, amounts, or refresh output.
