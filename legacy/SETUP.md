# Aqrab — setup

## Run it

A plain static site. Drop this folder on any host (Netlify, Cloudflare Pages),
or open `index.html` from disk. No build step, no dependencies, no backend.

## The admin screen

Settings -> tap the version number 5 times -> test tools appear -> **open
admin**.

It reads the same browser storage the app writes, so it is live: log a prayer,
open admin, the numbers have already moved. It shows consistency and on-time
rate, days logged, prayers logged, Sunnah ticks, the rate for each prayer, which
status gets chosen, the last 14 days, and the events counted.

**What it cannot do.** It shows one device: this browser. A real admin panel
shows every user at once, and that needs a server. Everything on the screen is
the same data the app would send if one existed.

## If you add a server later

`config.js` is already wired for it:

```js
window.AQRAB_ENDPOINT = 'https://YOUR-PROJECT.supabase.co/rest/v1/aqrab_pings';
window.AQRAB_KEY = 'your-anon-key';
```

`supabase.sql` creates the table with an insert-only policy. Until you fill
those in, nothing is sent and no device id is created.

The test tools also export `daily.json`, `prayers.json` and `mix.json`, which
match the datasets in the Claude admin panel if you want the bigger layout.
