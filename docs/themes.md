# Writing a theme

A theme gives Steward its setting: every word on the glasses, what the model is told about the world, and every picture. It is data only. Nothing in a theme runs, and no theme can change the game's numbers, so every theme plays the same.

The quickest start is a copy of a built-in theme, with the words and pictures changed. This page follows `themes/starship` (Tiny Bridge, a shabby starship played for dry humour), which was made that way from `themes/fantasy` (The Crooked Crown).

## The folder

```
themes/<id>/
  theme.yaml    the words, the requests and the book, what the model is told
  art.yaml      every picture, as rows of # (lit) and . (dark)
  sheet.png     every picture drawn at the glasses' own size (made by the sheet tool)
```

The folder's name is the theme's `id`: lower-case letters, digits and dashes. Built-in themes live in `themes/` in the repository. Your own go in the data volume's `themes/` folder (`STEWARD_THEMES`, `/data/themes` by default) and show up in the phone's theme picker without a restart. A theme with any error is listed as unavailable, with its reason, and never played.

## theme.yaml

| Key | What it holds |
|---|---|
| `id`, `name`, `version` | The folder's name, the game's title in this setting, and a whole number. |
| `lexicon` | Every word the screens show: about ninety keys, twenty-one of them for the major story, under `major`, and fifteen for your Claude Code sessions, under `work`. The check lists any you leave out. |
| `meters` | For each of `wealth`, `people`, `power` and `magic`: its `label` (shown on screen and to the model), its `noun` (how a sentence names it), and the end of a reign when it is `empty` or `full`. |
| `items` | What each kind of item is said to do: `steady` and `meter_ward` (each may use `{meter}`), `ward`, `second_wind` and `keepsake`. |
| `looks` | The kinds of visitor the model may pick from, each with a portrait. |
| `news_look` | Which look brings the news. |
| `dilemmas` | `D01` to `D12`: each one's `token` (the word the model sees), `ask` (what it means), `look`, and `book` (a `name` and `plea` used when no model answers). |
| `book_outcome` | What comes of a choice for someone from the book. May use `{name}`. |
| `major_book` | One or more major stories of your own, told when the model cannot write one. |
| `stewards` | At least 4 names for the Stewards who do the work of your Claude Code sessions, one picked for each. |
| `prompt` | What the model is told: `world`, `voice`, `herald` (who brings news), `cast` (a list; one is offered to each new visitor), `hooks`, `gifts`, `not_people` (never listed as a story's people), `fallback` (when an answer leaves the outcome blank; may use `{name}`), `epics` (at least 8 ideas for a major story), and optional `tasks`. |

The start of the starship's:

```yaml
id: starship
name: Tiny Bridge
version: 1

lexicon:
  title: TINY BRIDGE
  ruler: Captain           # "Captain IV"
  rulers_numeral: roman
  reign: command
  day: Cycle
  realm: the ship
  seat: the bridge
  office: the command      # "Salvaged for the command: ..."
  item: { one: salvage, many: salvage }
  chronicle: SHIP'S LOG
  news_tag: FLEET DISPATCH
  over: { tag: YOUR COMMAND, who: IS OVER, text: "{end} The {nth} captain held command for {days} cycles. The log goes on." }
  # ... and the rest
```

The meters stand for the same thing in every theme: `wealth` is what can be spent, `people` the goodwill of the ruled, `power` the means to compel and defend, and `magic` the strange force of the setting. Only their words change. On the starship `magic` is Technology, and the ids never reach the model or the screen, so no magic gets into the ship:

```yaml
meters:
  wealth:
    label: Credits
    noun: the accounts
    empty: The accounts hit zero. The crew sold the ship, and you with it.
    full: So many credits piled up that the owners sent a nicer captain to spend them.
  magic:
    label: Technology
    noun: the systems
    empty: The last working system gave up. The ship drifts on without you at the helm, or anywhere.
    full: The ship's mind decided it no longer needed a captain.
  # ... people (Crew) and power (Fleet)
```

A story's climax, or an echo, can win an item. The game picks what kind it is and what it does; the model is told that, in these words, and only names the item to fit. The player reads the same words when the item is won and in the chronicle. There is a steadying item and a ward for each meter (`{meter}` is the meter's `noun`), the ward that catches any meter, second wind, which turns back a choice that would end the reign, and the keepsake, which does nothing. The wards and second wind work once a reign. The starship's:

```yaml
items:
  steady: keeps {meter} steady
  meter_ward: once a command, hauls {meter} back from the edge
  ward: once a command, pulls a gauge back from the edge
  second_wind: "once a command, files one fatal mistake under 'did not happen'"
  keepsake: a souvenir of the trip
```

Write them short: on the glasses each shows as a line of its own, as in "Once a command, hauls the accounts back from the edge."

Each dilemma moves the meters by the same amounts in every theme, so write its `ask` to fit:

| Slot | Approve | Refuse | The fantasy asks |
|---|---|---|---|
| D01 | wealth -2, power +2, people +1 | people -1, wealth +1 | rebuild the old stone bridge |
| D02 | wealth +3, people -1, magic -1 | wealth -1, people +1 | sell one guild the salt trade |
| D03 | people +3, power -2 | people -2, power +1 | pardon the poachers |
| D04 | wealth -3, magic +2, people +1 | magic -1, wealth +1 | open a school of letters and lore |
| D05 | power +2, wealth -2, magic -1 | power -2, magic +1 | cut down the moon-grove for a palisade |
| D06 | people +2, wealth -2, power +1 | wealth +1, people -1, power -1 | hold a jousting tournament |
| D07 | magic -2, wealth +1, people +1 | people -1, magic +1 | ban fortune-tellers from the markets |
| D08 | wealth +2, people -1, power -1 | wealth -2, people +1 | mix copper into the silver coins |
| D09 | wealth -2, people +1, magic +1 | wealth +1, people -1, magic -1 | let the herb-witches open a house of healing |
| D10 | magic +3, people -1, power -1 | magic -2, power +1 | wake the clay giant under the old keep |
| D11 | power +2, magic -2, wealth +1 | power -1, magic +1 | melt the temple's moon-silver into spearheads |
| D12 | people +3, power -2, wealth -1 | people -3, power +1 | give the army's winter stores to the flooded villages |

D01 spends money on something everyone uses, and it helps defence too, so on the starship it overhauls the air scrubbers:

```yaml
dilemmas:
  D01:
    token: fix_air
    ask: overhaul the air scrubbers on the crowded decks
    look: colonist
    book:
      name: Deck Warden Ilse
      plea: "The scrubbers on deck nine wheeze like an old dog, Captain. Fix them before somebody stops breathing."
```

Tokens are lower-case words joined by underscores. Pick ones that belong to your setting: a small model that sees another setting's word will write that setting. The fantasy's D10 is `wake_golem`; in a starship's prompt it would bring golems on board, so there D10 is `test_drive`.

What the model is told about the world is a few lines, not an essay:

```yaml
prompt:
  world: a small, slightly shabby starship far from home, played for dry humour. No brands or famous people from our world.
  voice: Visitors speak plainly and briefly, in their own voice. Give each new visitor a plain, memorable name.
  herald: the comms officer
  cast:
    - a hydroponics tech
    - a customs drone with opinions
    # ... thirty or so; one is offered to each new visitor
  hooks: a distress signal, a mutiny brewing, a strange reading on the scanners, a stowaway, a derelict that answers back
  gifts: a salvaged device, an ally's transponder code, a star chart
  not_people: [captain, commander, sir, crew, ship, bridge, command]
```

Some lexicon keys are templates and take placeholders in braces. A placeholder a key does not take is an error, and so is one left unfilled, so you find out from the check rather than from the glasses:

| Key | Placeholders |
|---|---|
| `tap` | `{move}` |
| `over.text` | `{end}` (the meter's end-of-reign words), `{nth}` ("3rd"), `{days}` |
| `unreachable.text`, `chronicle_error` | `{error}` |
| `story.seed`, `story.climax`, `story.echo`, `story.ends`, `story.ended` | `{title}` |
| `story.part`, `story.progress` | `{title}`, `{part}`, `{of}` |
| `won` | `{gift}` |
| `saved` | `{item}`, `{meter}` (the meter's label, in lower case) |
| `reprieved` | `{item}` (second wind turned back a choice) |
| `entry` | `{choice}`, `{reign}`, `{day}`, `{outcome}` |
| `ending` | `{text}` |
| `facts.reigned` | `{nth}`, `{days}`, `{end}` |
| `facts.stepped_down` | `{nth}`, `{days}` |
| `facts.ended` | `{title}`, `{outcome}` |
| `facts.chapter` (a chapter won) | `{nth}`, `{chapter}`, `{title}` |
| `facts.major` (a major story finished) | `{title}`, `{epithet}` |

`item_used` takes none: the chronicle shows it beside a once-a-reign item already used this reign ("spent this reign"). `rulers_numeral` is `roman` or `arabic`. A `rules` key is refused: themes cannot change the numbers.

Most themes leave `prompt.tasks` out; the starship does. The Ashen Throne gives its own `petition`, `story` and `climax`, so that every plea says what it costs in blood. To replace what the model is asked to write for one kind of visitor, give `petition`, `seed`, `story`, `climax`, `echo` or `news` a template of your own. Every one may use `{name}`, `{ruler}`, `{realm}`, `{seat}`, `{office}`, `{day}`, `{reign}`, `{herald}`, `{hooks}`, `{gifts}` and `{cast}`; `story` may also use `{title}`, `{part}`, `{parts}` and `{turn}`, and `climax` and `echo` may use `{title}` and `{effect}` (what the item to be won does, from `items`).

## Major stories

A major story is the long arc above the four-part stories: five chapters, each won by the stories that serve it, then a finale with a clean ending and a costly one. It leaves a rare item, its relic, and a name for the line of rulers, its epithet. The model plans each one in a single answer, starting from one of your `prompt.epics`; when it cannot, your `major_book` is told instead, the first not yet told, then each in turn. The starship's:

```yaml
major_book:
  - id: long-way-home
    title: The Long Way Home
    premise: A jump went wrong. The ship is somewhere no chart covers, and home is a rumour.
    opening: The navigation computer has started answering every question with "unclear".
    epithet: the Long Way Rounders
    chapters:              # exactly five
      - title: Where, Exactly
        brief: a navigator who sells guesses, a probe that came back changed, and a stowaway who says she has been here before
        keystone: { name: Navigator Pell, look: pilot, request: "I can tell you where we are, Captain. It will cost you, and I will be guessing.", kind: open_classes, serves: approve }
      # ... four more
    finale:
      name: Councillor Abara
      look: envoy
      request: Captain, the station votes tonight on whether you exist. Stand the whole station a round and you will probably win.
      kind: share_rations
      serves: approve
      won: The station votes the ship alive by a comfortable margin. Someone quietly takes your names off the memorial.
      costly: The ship docks, technically alive. The memorial stays up, and the condolence cards keep arriving.
    relic: { name: The Homeward Chart, about: "Every wrong turn the ship took on the way back, drawn as one long, embarrassed line." }
```

The `brief` is what the chapter's stories are written from. A keystone is the visitor at the heart of a chapter: the game brings them when the chapter has no story under way, so a major story moves on without a model. `kind` is a slot (`D06`) or its token, `look` one of your looks, and `serves` the choice that moves the major story on, `approve` or `refuse`. The finale's `won` is how it ends after the choice that serves it, `costly` after the other.

Write each epic as one or two sentences that could carry five chapters: something big and specific, with somewhere to go ("The only wormhole home has started to close, at a rate the engineers describe as rude."), not "defeat the villain".

The words under `lexicon.major`:

| Key | Where it shows | Placeholders |
|---|---|---|
| `herald` | The name the herald's lines come under | none |
| `begins` | The herald's news when a major story begins | `{title}`, `{opening}` |
| `inherited` | The herald's news on a new ruler's first day | `{nth}`, `{title}`, `{chapter}` |
| `story` | The tag on a chapter's visitor ("The Long Way Home, Leg II: The Narrows Toll") | `{title}`, `{numeral}`, `{chapter}` |
| `finale` | The tag on the finale's visitor | `{title}` |
| `won`, `setback` | What came of a chapter won, or of the choice that did not serve it | `{title}`, `{numeral}`, `{chapter}`; `setback` `{title}`, `{chapter}` |
| `complete` | What came of the finale | `{title}`, `{epithet}` |
| `furthest`, `behind` | The reign-over screen: this ruler won more chapters than any before, or one before won more | `{title}`; `{nth}`, `{chapter}` |
| `last` | The finale, named as if a chapter ("as far as final approach") | none |
| `heading`, `chapter_won`, `chapter_now`, `chapter_ahead`, `finale_next`, `best` | The chronicle's page for the major story under way | `{title}`; `{numeral}`, `{chapter}`, `{nth}`; `{numeral}`, `{chapter}`, `{won}`, `{needed}`; `{numeral}`, `{chapter}`; none; `{nth}`, `{won}` |
| `done_heading`, `done`, `ending_won`, `ending_costly` | The chronicle's page of those completed | none; `{title}`, `{epithet}`, `{ending}`; none; none |

Keep `won`, `setback` and `complete` short: each shows as one line on the glasses, with what came of the choice under it.

## Stewards

When Steward follows your Claude Code sessions, each session gets a Steward from your `stewards`, with a face from your `looks`, and the realm talks about them in your words, under `lexicon.work`. A Steward's face and your emblem travel with what they ask, so they show even while another theme is played. The starship's:

```yaml
  work:
    steward: First Officer
    front: YOUR OFFICERS
    quiet: No officer is on duty. The bridge runs all the same.
    audience: FIRST OFFICER ON THE LINE
    leave: FIRST OFFICER REQUESTS CLEARANCE
    report: FIRST OFFICER REPORTING
    allow: Authorise
    deny: Deny
    carry: Carry on
    done: Job complete
    ending: ends this command with honour
    appointed: "{name} takes the post of {steward} for {title}."
    retired: "{name}, {steward} for {title}, has been rotated home to retire."
    completed: "The {nth} captain saw {title} through, and handed over command after {days} cycles."
    news: "{steward} {name} reports: {activity}."
```

`front` heads the sessions page, and `quiet` stands in when there are none. `audience` heads an announcement when a session asks you something, `leave` when it asks leave to use a tool, and `report` when it has finished a turn. `allow` and `deny` answer a request for leave; `carry` and `done` answer the end of a turn, and `done` ends the reign with `completed`. `ending` is shown under `done` before it is chosen, so the player knows what it does. `appointed` and `retired` are remembered when a session's Steward starts and when a newer session in the same theme takes over. In these and `completed`, `{title}` is the session's project folder ("bakery-site"). `news` is what a Steward reports to court, with `{activity}` in plain words: the step of the plan under way and what it is doing ("step 3 of 7, fixing the menu (running npm test)").

## art.yaml

Each picture is a block of rows, every row the same width. The starship's android, a square head with an antenna, lamp eyes, a grille and bolts:

```yaml
portraits:
  android: |
    ......####......
    .......##.......
    .......##.......
    ..############..
    ..#..........#..
    ..#.###..###.#..
    ..#.#.#..#.#.#..
    ..#.###..###.#..
    .##..........##.
    .##..........##.
    ..#.########.#..
    ..#.#.#..#.#.#..
    ..#.########.#..
    ..############..
    .....#.##.#.....
    .##############.
```

| Group | Pictures | Size (width x height) |
|---|---|---|
| `portraits` | one for each look, plus `empty` (no one there) and `fallen` (the reign is over) | exactly 16 x 16 |
| `meters` | `wealth`, `people`, `power`, `magic` | exactly 8 x 8 |
| `chrome` | `emblem`, `item` | up to 8 x 8 |
| `figure` | `stand`, `cheer`, `hold`, `kneel`, `fallen`, `walk` | up to 10 x 8 |
| `thing` | `wealth`, `prize`, `tool`, `container`, `goods`, `message`, `light` | up to 11 x 9 |
| `place` | `tower`, `house`, `barrier` | up to 12 x 13 |
| `glyph` (optional) | `heart` 5 x 4, `spark` 3 x 3, `cloud` 16 x 5, `raincloud` 12 x 4, `bolt` 4 x 5, `smoke` 10 x 4, `pest` 5 x 3, `missile` 6 x 3, `ground` 48 x 1, `stand` 13 x 2 | up to the size given |
| `scenes` (optional) | your own lines for any scene | lines, not pictures |

The figures, things and places are ideas, not drawings of one setting. `tower` is the tall important place (a wizard's tower, a comms dish), `tool` is what those who hold power carry (a pike, a rifle), `barrier` is what protects (a shield, a blast door), `wealth` is money (a coin, a credit chip), `prize` something precious won, `container` an empty store, `goods` what people need, `message` a letter or a data pad, and `light` the strange force made visible (a flame, a reactor core). The starship's empty portrait is stars through the viewport, and its fallen one a captain's cap on the deck.

After each answer the glasses show a scene, put together from those parts on a stage of 48 x 17 cells. There is one for each meter going up or down (`wealth-up`, `power-down` and so on), and `treasure`, `saved` and `story`, and for a major story `chapter` (a chapter won) and `finale`. Each is one or more lines like `{ situation: crowd, pose: cheer, mood: joy }`, made of a `situation` (`crowd`, `solo`, `pair`, `pile`, `object`, `place`), the `pose`, `thing` or `place` that fills it, an optional `count` for a crowd (1 to 6) or `broken: true` for a place, and a `mood` (`joy`, `wonder`, `glory`, `anger`, `sorrow`, `ruin`, `want`, `threat`). Give `scenes` only to pick different lines for a scene; the starship keeps them all.

The moods are drawn with the glyphs. Leave a glyph out to keep the default, or redraw it. The defaults have arrows and moths, which do not suit a ship, so the starship redraws three and keeps the rest:

```yaml
glyph:
  # A missile and its exhaust, instead of an arrow.
  missile: |
    ..###.
    ######
    ..###.
  # Static, instead of a moth.
  pest: |
    #.#.#
    .#.#.
    #.#.#
  # Deck plating, instead of dotted ground.
  ground: |
    ###.###.###.###.###.###.###.###.###.###.###.###.
```

## Checking and reviewing

```bash
npm run steward -- theme check themes/<id>          # every error, each naming its file and key; exits 1 if any
npm run steward -- theme check themes/<id> --text   # theme.yaml alone, while the art is still to come
npm run steward -- theme sheet themes/<id>          # writes themes/<id>/sheet.png
npm run steward -- play --theme <id>                # play in a terminal, to try the prompts against the model
```

The starship was written in that order: the text first, checked with `--text`, then the art, then the sheet.

```
$ npm run steward -- theme check themes/starship
themes/starship: Tiny Bridge (starship) is good
$ npm run steward -- theme sheet themes/starship
themes/starship/sheet.png: 928 x 1248, 14 portraits and 19 scene lines (166239 pixels lit)
```

The sheet shows every portrait, the meters, the icons and every scene line, at the glasses' own pixels. Look at it before you commit: a picture that reads well as rows of `#` can look like something else at that size. A first try at the starship's habitat dome looked like a face, and its missiles like fish. Commit the sheet with the theme, so a change to the art shows up in review.

`npm test` checks every folder in `themes/`: the theme loads, a request for every kind of visitor builds with every placeholder filled, an outline is asked for from each epic, its own major story plays through to the finale, every scene fits its stage, and its sheet matches its art. It also checks that no other built-in theme's words turn up in its prompts or on its screens: under the starship, nothing says crown or gold, and under the fantasy, nothing says credits or fleet.
