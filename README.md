> **Note:** This project is no longer actively developed. The code and releases stay available.

# split-fair

[![CI](https://github.com/z00mggwp/split-fair/actions/workflows/ci.yml/badge.svg)](https://github.com/z00mggwp/split-fair/actions/workflows/ci.yml)

**Who owes whom? Split a trip, a dinner or a flat without an account, ads or a daily limit.**

**[Open split-fair →](https://z00mggwp.github.io/split-fair/)**

- Add people and expenses, get a short list of payments that settles everything
- Equal or unequal shares: leave someone out, or count a couple twice
- Never off by a cent: amounts are whole cents and leftovers are handed out one by one
- **Download expenses (CSV)** saves one row per expense with the payer, currency, total and each person's share
- Reads `1,234.50` and `1.234,50`
- Share the group as a link. The data is inside the link, after the `#`, which browsers do not send to the server
- Saved in your browser

The link is a snapshot. If someone adds an expense, they send a new link. Anyone who has the link can read the group.

## Develop

```sh
npm test
npm run serve   # http://localhost:8123
```

`site/split.js` has the arithmetic, including a randomised test that every group settles to zero. No dependencies.

## License

MIT
