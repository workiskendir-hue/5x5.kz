<p align="center"><img src="brand/5x5-kz.svg" height="48" alt="5x5.kz"></p>

<h3 align="center">A private CS2 league for your friends: ratings, fair teams, game-night lobby</h3>

<p align="center">
Import your matches from <b>CyberShoke</b> (FastCup supported in the data model), get <b>HLTV-style Rating 3.0 with round Swing</b>,<br>
split 10 friends into balanced teams in one click, and run the whole game night from one page.<br>
Free to host on Cloudflare. No servers to rent.
</p>

<p align="center">
<a href="https://5x5-kz.work-iskendir.workers.dev">Live league</a> ·
<a href="#deploy-your-own-league-15-minutes">Deploy your own</a> ·
<a href="#по-русски">По-русски</a>
</p>

![Home](docs/home.png)

## Why

We are a group of school friends who play CS2 5×5 every week on public platforms. The platforms show one match at a time. They don't show who carries the group over months, which duos win together, or how to split ten people so the game stays close. So we built our own league page. It turned out to be useful, so here it is for any friend group.

## Features

- Telegram bot: tonight's poll with buttons in your group chat, leaderboard, automatic game-night results.
- FACEIT import: matches where your league plays together, pulled hourly.
- Story images (1080×1920) for the game night and for a player card, one tap to share.

- **Ratings.** Rating 3.0 (kills, round Swing, damage, survival, KAST, multi-kills), league points (Elo), form and seasons.
- **Fair teams.** Balance 10 players into 5v5 with win odds. You get alternative splits, plus chemistry and duel stats for pairs.
- **Game-night flow.** Who's in and at what time → roster (or paste the list from your group chat) → lobby styled like CyberShoke/FastCup: Bo1/3/5, map picks, settings, team chat → live score → results and MVP. State is shared in real time.
- **Pages.** Player profiles, last-night recap with awards, hall of fame, weapons, head-to-head.
- **Skins.** WeaponPaints-compatible loadout picker, with weekly market prices and ready-made packs.
- **Login.** Steam login (OpenID). No passwords.
- **Import.** One-click match import: a bookmarklet on your CyberShoke "Sessions" page sends new matches. GitHub Actions recalculates everything and redeploys.
- **Mobile-first.** Works on phones: lobby, chat and stats included.

| Balance | Lobby | Player |
|---|---|---|
| ![](docs/balance.png) | ![](docs/lobby.png) | ![](docs/player.png) |

## How it works

```
CyberShoke "Sessions" page ──bookmarklet──▶ Cloudflare Worker (/api/import, D1 queue)
                                                   │ repository_dispatch / hourly cron
                                                   ▼
                                   GitHub Actions: parse → Swing → unify → build
                                                   │ git push
                                                   ▼
                                   Cloudflare Workers Builds → your site (static + API)
```

- `v2/`: the app (vanilla JS, a single page; `views*.js`).
- `standalone/`: styles, i18n, Steam login client. `build.py` bundles everything into one `site/index.html`.
- `worker/index.mjs`: the API. Steam login, shared game-night state, loadouts, Steam avatars, import queue. Storage is Cloudflare D1.
- `unify.py`, `r3.py`, `r3_swing_np.py`: stats pipeline, Rating 3.0 and the round win-probability model for Swing.
- `scripts/`: importer (`parse_t.py`, `import_pending.py`), demo league generator, weekly skin prices.

## Deploy your own league (15 minutes)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/workiskendir-hue/5x5.kz)

The button forks the repo into your GitHub, creates the D1 database and deploys the Worker. It asks for `STEAM_API_KEY` (get it at https://steamcommunity.com/dev/apikey); `TG_TOKEN` and `GH_TOKEN` are optional and can stay empty.

After the first deploy:

1. In your fork, set `ADMIN_SIDS` in `wrangler.jsonc` to your SteamID64. Admins get the import bookmarklet.
2. Edit `league.config.json`: league name, your site URL (`https://<name>.<subdomain>.workers.dev`), guests, aliases for second accounts. Push, and Cloudflare redeploys.
3. Optional: for instant updates after an import, add the secret `GH_TOKEN` (fine-grained GitHub token, *Contents: read & write* on your fork). Without it, the importer runs hourly in the evening (see `.github/workflows/import.yml`).

Manual route: fork, then **Cloudflare → Workers & Pages → Create → Import a repository**, deploy command `npx wrangler deploy`, then add the secrets in **Settings → Variables and secrets**.

### Telegram bot (optional)

1. Create a bot with [@BotFather](https://t.me/BotFather), add its token as the secret `TG_TOKEN`.
2. Sign in on your site as an admin, open **Profile → Settings** and press **Connect Telegram bot** (sets the webhook and commands).
3. Add the bot to your group chat. `/ks 20 21 22` starts tonight's poll with buttons; players link their Steam from **Profile → Settings → Link Telegram**. `/top` shows the leaderboard. After each game night the bot posts the results by itself.

### FACEIT import (optional)

1. Create an app at [developers.faceit.com](https://developers.faceit.com) and copy a **Server side** API key.
2. In your GitHub repo: **Settings → Secrets and variables → Actions → New repository secret**, name `FACEIT_API_KEY`.

The hourly importer then looks up every league player on FACEIT and pulls recent CS2 matches where at least 8 of 10 players are from your league (change with `"faceit": {"min_league": 8}` in `league.config.json`). FACEIT gives no round data, so these maps have no KAST or sides; the rating uses HLTV 1.0.

### Start with your own matches

The repo ships with a fictional demo league. To switch to yours:

```bash
rm raw/cybershoke_full.json raw/r3_swing_out.txt raw/weapons_cybershoke.json
echo '{"matches":[]}' > raw/cybershoke_full.json && echo "# league" > raw/r3_swing_out.txt && echo '{}' > raw/weapons_cybershoke.json
python3 unify.py && mv pm.json players.json matches.json duels.json weapons.json steam.json v2/ && python3 standalone/build.py
git commit -am "My league" && git push
```

Then open your site, log in with Steam and go to **Profile → Settings**. Drag **"⇪ Отправить в 5x5"** to your bookmarks bar. After a game, open your CyberShoke profile → **Sessions** and click the bookmark.

### Local development

```bash
pip install numpy scikit-learn
python3 scripts/demo_league.py && python3 unify.py && mv pm.json players.json matches.json duels.json weapons.json steam.json v2/
python3 standalone/build.py                  # → standalone/cs2-league.html (opens from disk) and site/index.html
npx wrangler dev --local                     # site + API on http://localhost:8787
```

## Contributing

Issues and PRs are welcome. Ideas: FACEIT import, FastCup bookmarklet, a CS2 server plugin that reports live scores to the lobby, more languages.

## License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE.md). Not affiliated with Valve, CyberShoke or FastCup.

---

## По-русски

**5x5.kz** — сайт закрытой CS2-лиги для своих. Ты загружаешь матчи с CyberShoke, сайт считает рейтинг в стиле HLTV 3.0 со Swing по раундам и за один клик делит десятку на равные команды. Весь игровой вечер идёт на одной странице:
- сбор: кто и во сколько;
- составы;
- лобби с картами и настройками;
- счёт и итоги с MVP.

Мы сделали его для своей компании одноклассников, которые каждую неделю играют 5×5, и выкладываем для всех.

Хостинг бесплатный, на Cloudflare. Развернуть свою лигу — кнопка «Deploy to Cloudflare» в разделе [Deploy your own league](#deploy-your-own-league-15-minutes) выше: она сама сделает форк, базу D1 и деплой, спросит ключ Steam. Есть Telegram-бот лиги (сбор кнопками в чате, топ, итоги вечера) и картинки для сторис. Матчи загружаются закладкой «⇪ Отправить в 5x5» со страницы «Сессии» на CyberShoke.
