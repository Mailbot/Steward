# Steward

![Steward: a game for Even Realities G2, played while Claude Code works](docs/images/steward-title.png)

Steward is a game for Even Realities G2 glasses. Someone comes before you with a request, you approve or refuse it with a swipe of the R1 ring, and four meters move. Let any meter empty or fill and your reign is over. Each visitor is written as you play by a model, in Ollama on your own machine or through an OpenAI-style API such as Azure OpenAI, and the world remembers: stories run across many visitors, and old decisions come back.

The setting comes from a theme. Steward ships with five: `fantasy` (The Crooked Crown, a whimsical kingdom), `starship` (Tiny Bridge, a shabby starship), `ashen` (The Ashen Throne, a dying star-dominion under an Emperor who cannot stay dead: dark, cruel and bloody), `crawl` (Dungeon Crawler World, a lethal game show in a dungeon under the Earth, broadcast to the galaxy: you lead a party of survivors down floor by floor, and the stairs only go down) and `neon` (Neon District, a rain-soaked megacity where the corporations own the sky: you are the Boss of one city block, running it from a rooftop office). You can add your own.

## Play it now

[stewardplay.com](https://stewardplay.com) runs Steward for you, with nothing to set up. Sign in there and play in your browser. On your glasses, scan the code the sign-in page shows in the Even app's developer mode. To play while Claude Code works, [add the plugin](#play-while-claude-code-works).

## Run it

You need Docker. From the repository:

```bash
docker compose up -d
```

That starts three services:

| Service | What it does |
|---|---|
| `steward` | The game's server and the glasses app, on port 8090. No shell, not root. |
| `ollama` | The model that writes each visitor. |
| `ollama-pull` | Downloads the model the first time (`llama3.2`, about 2 GB), then stops. |

Open `http://<this computer's address>:8090` on a phone or in a browser to play straight away. Until the model has downloaded, visitors come from the theme's own book.

- Already run Ollama? Set `OLLAMA_HOST` in `.env` (for one on this computer, `http://host.docker.internal:11434`) and start the game alone: `docker compose up -d steward`.
- No machine for a model? Use an OpenAI-style API instead (OpenAI, Azure OpenAI and the like): set `STEWARD_MODEL_API=openai`, `OPENAI_BASE_URL` and `OPENAI_API_KEY` in `.env`, and start the game alone: `docker compose up -d steward`.
- Have an NVIDIA GPU? A bigger model writes better visitors: `STEWARD_MODEL=qwen2.5:7b docker compose -f docker-compose.yml -f docker-compose.gpu.yml up -d`.
- Just the image: `docker build -t steward .`, then `docker run -d -p 8090:8090 -v steward-data:/data -e OLLAMA_HOST=http://<ollama>:11434 steward`.

Each theme keeps its own game in the `data` volume, so it survives restarts and upgrades. `docker compose down -v` forgets it, and the model too.

## Play

On the glasses, use the R1 ring (the temple touchpads do the same):

| Ring | Main screen | What came of it | Your sessions | Chronicle |
|---|---|---|---|---|
| Swipe up | Approve (news: carry on; a Steward's report: scroll) | | The row above | The row or page before |
| Swipe down | Refuse (news: carry on; a Steward's report: scroll) | | The row below | The next row or page |
| Tap | The next ruler, once a reign is over; carry on after a Steward's report; try again if the server is out of reach | Carry on | Open that session's court, or the chronicle | Open a section; in one, back to the contents |
| Hold | Your sessions | Your sessions | Back | Back |
| Double tap | Leave (the glasses ask first) | Leave | Leave | Leave |

The chronicle opens on its contents: the major story chapter by chapter, each tale and how far it has got, the treasures you hold (what each does, and whether it is ready or spent this reign; you hold four, and a fifth takes the oldest's place), and what the realm remembers.

Each answer shows which meters it moves, never how far. An icon lit behind its meter means it is near an edge, and both edges end the reign. When an answer has something to tell, a scene for it follows; tap to carry on. Swipes do nothing there, so a swipe meant for one visitor can't answer the next.

In a browser, use the buttons under the preview, or the keys: ↑ approves, ↓ refuses, Enter is a tap and C is a hold.

### Major stories

A few days into the first reign the herald announces a major story: a long arc in five chapters that runs across many rulers. Each chapter is won by the stories that serve it; at a chapter story's climax one choice moves it on and the other sets it back, and that is often not the choice that saves your meters. The finale ends it cleanly or at a cost, leaves a rare item and gives your line a name. The model writes each one; with no model, the theme's own is told.

## Play while Claude Code works

Steward can follow your Claude Code sessions. Each session gets a Steward, named in the theme's own words, who does the work while you hold court. The front page lists your sessions; open one, and its theme's realm is the one you play.

![A visitor answered while a Claude Code session works, then its question answered from the glasses](docs/images/steward-question.gif)

- **While it works,** a bubble along the foot of the screen shows its Steward, how far through its plan it is ("3 of 7") or how long it has been at it, and what it is doing right now ("running npm test", "changing menu.ts") with the step of the plan it is on. The Steward's name stays put; words too long for the bubble move through it a word at a time. Its Steward reports to court when Claude starts a new step of its plan, or every five minutes, with the step it is on and what it is doing, and every so often a petitioner's worry quietly echoes the work.
- **When it needs you,** the game stops for an announcement: Claude's question with its own options, or leave to use a tool. It opens on what Claude asks, all of it: swipe to scroll, tap for the list of answers. There, swipe between the question, each answer and Confirm. Tap an answer to choose it; one too long for its line opens so you can read the whole of it (tap again to go back). Then tap Confirm to send the answer chosen. Hold to answer at the keyboard instead. Nothing in the game moves until it's answered.
- **When a turn ends,** its Steward reports what it said, in brief, read and answered the same way. Carry on, or call the work done, which ends the reign with honour. If you weren't playing then, the box says it's done, with a line of summary, until you tap for the whole report: how long it took, how many files changed, and its main points. The phone shows each session's plan, what it did lately, and Claude's whole reply.
- **Each new session takes a realm of its own,** so you can tell them apart at a glance: one no other session at work is in. Once every theme is taken, the newest takes the realm of the one quiet longest, and that Steward moves on; the realm remembers both. The game follows the newest Steward to their realm, unless you opened another session yourself.

To set it up, add the Steward plugin. In Claude Code, type:

```
/plugin install steward --marketplace Mailbot/Steward
```

It asks which server to use: leave it as it is for Steward Cloud, or give your own (`http://localhost:8090`). With Steward Cloud, the next session shows a link: open it, sign in, check the code, and press **Connect**. Nothing to copy. A server of your own with no token needs nothing more; one with a token takes it in the plugin's options (`/plugin`, **Installed**, **steward**, **Configure options**). The plugin needs Node.js 18 or later.

Claude Code then sends each session's hooks to the server, and a new session says in the terminal which realm is its own. The plugin sends only what the game reads: the session, the project folder's name, the first line of your prompt, each tool's name with its command, file name or search, Claude's plan and questions, and its last reply. It never sends what a file holds or what a command printed. A question waits for you only while you're playing (you've done something in the game in the last two minutes). If you don't answer it within about four minutes, or you aren't playing, or Claude Code stops waiting, it's asked at the keyboard as usual. If the server can't be reached, Claude Code carries on as if there were no plugin.

Without the plugin, print the settings for your server and token, and paste them into `~/.claude/settings.json`, or a project's `.claude/settings.local.json` (they hold your token, so keep them out of anything you commit). These send each hook whole, as Claude Code gives it, file contents and command output included, so the plugin is the better way to a server that isn't yours:

```bash
npm run steward -- hooks --server http://<this computer's address>:8090 --token <token>
```

What the server keeps: each session's project folder name, the first line of what you asked, a few words on what it is doing (a command's program and subcommand, never its arguments, and a file's name, never its path or contents), Claude's plan, the text of any question, and Claude's last reply until it starts on something new. The petition writer is told only that first line and those few words, and only for the court that's open. No file contents or command output are kept. `STEWARD_ECHO=off` tells the writer nothing.

To see it without Claude Code, play a recorded session into the server:

```bash
npm run steward -- replay tools/replay/bakery.json --server http://127.0.0.1:8090 --token <token>
```

It has two sessions, a question, leave to install packages and the end of a turn. `--speed 2` plays it twice as fast.

## Speaking to Claude (experimental)

If the server has a speech-to-text service, you can answer a session in your own words as well as by choosing an option:

- **A question:** what you say is your answer, as if you had typed it at the keyboard instead of picking one of Claude's options.
- **The end of a turn:** what you say is Claude's next instruction, and it carries on with it.

The glasses record you and send the sound to the server, which writes it down and sends the text back. You read it and confirm it before it goes to Claude. Playing in a browser instead, your computer's microphone does the same; the browser asks first, and only on an https page or localhost.

This is experimental. It is made for the sound the Even Hub simulator sends, which comes from your computer's microphone, and the writing down has been tested, but it has not yet been tried on real G2 glasses.

To turn it on, set the service in `.env`. For OpenAI:

```bash
STEWARD_TRANSCRIBE_URL=https://api.openai.com/v1
STEWARD_TRANSCRIBE_KEY=<key>
STEWARD_TRANSCRIBE_MODEL=gpt-4o-mini-transcribe
```

For Azure OpenAI, use the deployment's own address (Azure's `/openai/v1` address doesn't take speech):

```bash
STEWARD_TRANSCRIBE_URL=https://<resource>.openai.azure.com/openai/deployments/<deployment>?api-version=2025-03-01-preview
STEWARD_TRANSCRIBE_KEY=<key>
```

A Whisper server of your own that speaks the same API works too. If it gets your language wrong, set `STEWARD_TRANSCRIBE_LANGUAGE` (`en`, say). Without `STEWARD_TRANSCRIBE_URL`, nothing changes.

With it on, the end of a turn waits for your answer, as a question does, but only while you're playing (you've done something in the game in the last two minutes). Otherwise it is only told, and Claude stops at once, as before. Carry on, or hold to answer at the keyboard, and Claude stops and waits for you there; call the work done and the reign ends as before. If you don't answer within about four minutes, Claude stops as usual and the report stays on the glasses. The end of a turn now waits through the plugin's hook, so update the plugin; if you pasted the settings instead, print and paste them again.

It costs little: gpt-4o-mini-transcribe is about $0.003 a minute of speech, so a short answer costs a fraction of a cent. The server writes down at most 40 answers in any ten minutes.

What you say goes to the transcription service you set, and nowhere else. The server holds the sound in memory only while it's being written down and doesn't store it or the text; its log notes only how many seconds each answer was. The text you confirm goes to Claude, as typed words would.

## Put it on your glasses

The Even app on your phone must be able to reach your server (the same Wi-Fi, or a VPN such as Tailscale).

To try it, show a QR code and scan it in the Even app's developer mode:

```bash
npx @evenrealities/evenhub-cli qr --url http://<address>:8090
```

With a token, put it in the address: `--url "http://<address>:8090/?token=<token>"`. The app keeps it.

To install it, pack an `.ehpk` that plays on your server, then upload it through the [Even Hub](https://hub.evenrealities.com) portal or with `evenhub upload`:

```bash
npm ci
STEWARD_SERVER=http://<address>:8090 npm run pack --workspace packages/client
```

That writes `packages/client/steward.ehpk`. You can still change the server (under Where to play), switch theme and set the difficulty on the phone.

## Steward Cloud

Steward Cloud runs the game for you at [stewardplay.com](https://stewardplay.com), so there is no server or model to set up. Each player signs in there and gets a token, and plays their own game with it. It runs from a separate, private repository.

The settings on the phone offer it beside your own server when the app is built with its address. Pack an app for the cloud with `STEWARD_CLOUD=https://<cloud address> npm run pack --workspace packages/client` (add `STEWARD_SERVER` too, and the app can play either). For the image, set `STEWARD_CLOUD` in `.env` before `docker compose build`.

Pick Steward Cloud under Where to play. Without a token, the page offers to sign in, and the sign-in page sends you straight back, ready to play. You can also paste a token there, or open the play link the sign-in page gives you.

The difficulty changes which requests come, never what an answer does: easy sends fewer that make things worse, hard sends more. It takes effect from the next visitor, and each theme's game keeps its own.

## Settings

Put these in `.env` (copy `.env.example`):

| Variable | Default | What it does |
|---|---|---|
| `STEWARD_PORT` | `8090` | The port the game is served on. |
| `STEWARD_MODEL` | `llama3.2` | The model that writes the visitors (`gpt-4.1-mini` on an OpenAI-style API; on Azure, the deployment's name). |
| `STEWARD_MODEL_API` | `ollama` | `ollama`, or `openai` for an OpenAI-style API. |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | The API's address, up to its version. Azure OpenAI's is `https://<resource>.openai.azure.com/openai/v1`. |
| `OPENAI_API_KEY` | unset | The API's key. |
| `STEWARD_THEME` | `fantasy` | The theme to start on. The phone page can switch it. |
| `STEWARD_DIFFICULTY` | `normal` | How hard a new game is: `easy`, `normal` or `hard`. A game already kept stays at its own. The phone page can change it. |
| `OLLAMA_HOST` | `http://ollama:11434` | Your own Ollama, instead of the one in Compose. |
| `STEWARD_TOKEN` | unset | When set, every API call needs it. |
| `STEWARD_STALL_MS` | `15000` | How long the model may go without writing before the game gives up on it and uses the book. |
| `STEWARD_QUEUE` | `3` | How many petitioners are written ahead, 1 to 10. |
| `STEWARD_NUM_PREDICT` | `420` | The most tokens the model may write per visitor, by kind: `petition=160,news=80` (kinds `petition`, `seed`, `story`, `echo`, `news`); a number alone sets every kind. A major story's outline is `major`, 1000 unless named. |
| `STEWARD_KEEP_ALIVE` | `30m` | How long Ollama keeps the model loaded after a visitor: `30m`, `2h`, or `-1` for good. |
| `STEWARD_MIN_ANSWER_MS` | `0` | The least time a visitor is in front of you before your answer is taken, in milliseconds. An answer sent sooner waits until then, so no one can answer faster than they can read, or make the model write faster than that. |
| `STEWARD_ECHO` | `soft` | How often a petitioner's worry echoes what your Steward is working on: `off`, `soft` (about one in three) or `strong` (two in three). |
| `STEWARD_PAUSE_MINUTES` | `0` | After this long with no one playing, a page left open stops checking the server, until its player plays again. `0` never pauses. |
| `STEWARD_TRANSCRIBE_URL` | unset | A speech-to-text service that speaks OpenAI's API, up to its version (`https://api.openai.com/v1`). On Azure OpenAI, the deployment's address: `https://<resource>.openai.azure.com/openai/deployments/<deployment>?api-version=2025-03-01-preview`. When set, you can answer Claude in your own words (experimental; see above). |
| `STEWARD_TRANSCRIBE_KEY` | unset | The speech-to-text service's key. |
| `STEWARD_TRANSCRIBE_MODEL` | `gpt-4o-mini-transcribe` | The speech-to-text model. |
| `STEWARD_TRANSCRIBE_LANGUAGE` | unset | The language you speak, such as `en`. Unset, the service works it out. |
| `CORS_ORIGIN` | `*` | Who may call the API from another origin. |
| `STEWARD_CLOUD` | unset | Steward Cloud's address, offered in the phone's settings. Built into the app: rebuild after changing it. |

Run outside Docker, the server also reads `PORT`, `STEWARD_DATA` (where games are kept; unset, they are not kept), `STEWARD_THEMES` (custom themes, `/data/themes` by default) and `WEB_ROOT` (the built glasses app).

The server is meant for your own network. Anyone who can reach its port can play your game unless you set `STEWARD_TOKEN`. It speaks plain HTTP, so put it behind a VPN or a proxy with TLS to reach it from outside.

## Themes

A theme is a folder with two files: `theme.yaml` holds every word the game shows and what the model is told about the setting, and `art.yaml` holds every picture as rows of `#` and `.`. A theme changes how the game reads and looks, never its numbers. Put a theme's folder in `themes/` in the data volume and it shows up in the picker. [docs/themes.md](docs/themes.md) says how to write one, check it and look over its art.

## Develop

You need Node 22.18 or later.

```bash
npm ci
npm test                                   # every test; no model or Docker needed
npm run typecheck
npm run build                              # the glasses app and the server bundle
npm start --workspace packages/server      # the server, from the source
npm run dev --workspace packages/client    # the app on :5173, its API through to the server on :8090
npm run steward -- play                    # play in a terminal against Ollama
npm run steward -- play --auto 30 --pace 5000 --timings   # 30 answers, 5 s apart: timings per kind, waits
npm run steward -- simulate                # many reigns with the book alone: how long they last
npm run steward -- balance                 # whole realms, stories and all, at each difficulty
npm run steward -- hooks                   # the Claude Code settings that send your sessions to a server
npm run steward -- replay tools/replay/bakery.json   # a recorded Claude Code session, played into a server
```

The phone page's Debug panel, folded away at the bottom, shows its log and the latest model calls (time to first token, total time, tokens), decisions (queue depth, whether the player waited, the difficulty) and pictures sent to the glasses (bytes, send time). The server's part comes from `GET /api/debug`, which needs the token like the rest of the API.

## License

MIT; see [LICENSE](LICENSE).
