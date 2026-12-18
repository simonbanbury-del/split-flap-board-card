# Split-Flap Board Card

A split-flap message board for Home Assistant dashboards. Every tile flips through the characters to reach its letter, with an optional mechanical clack.

![Split-flap board flipping to a new message](images/demo.gif)

- **Messages from your phone.** Type into the box under the board (or set an `input_text` from any automation) and the board flips to it. Messages expire after a few hours.
- **Alerts.** Point your automations at a second `input_text` and they take over the board for a short time.
- **Rotating pages** when nothing else is showing: clock and weather, any sensor or attribute you like, the nearest plane overhead (Flightradar24 integration) and colour-tile pixel art.
- **Pixel art.** Built-in designs (sunset, plane, chequered flag, night sky, rainbow, confetti, plus seasonal Christmas ones) or draw your own.
- **Puzzle mode.** Optional code-breaking game: the board shows a code, players type the answer, hints unlock after a few minutes.

Everything runs in your browser from Home Assistant's own data. The card makes **no external network requests** and stores nothing outside Home Assistant (apart from a per-device "sound on/off" setting in the browser).

| | |
|---|---|
| ![Message](images/message.png) | ![Clock and weather](images/clock.png) |
| ![Sensor page](images/text-page.png) | ![Plane overhead](images/flights.png) |
| ![Pixel art](images/art-sunset.png) | ![Puzzle mode](images/puzzle.png) |

## About this project

This is a hobby project, looked after in my spare time. If something breaks after a Home Assistant update, please [open an issue](https://github.com/simonbanbury-del/split-flap-board-card/issues) with your card YAML, Home Assistant version and the error text. Fixes, improvements and new pixel-art designs are very welcome as pull requests.

## Installation

### HACS (custom repository)

1. In HACS, open the three-dot menu → **Custom repositories**.
2. Add this repository's URL with category **Dashboard**.
3. Install **Split-Flap Board Card** and reload your browser.

### Manual

1. Copy `split-flap-board-card.js` to `/config/www/`.
2. Add it as a dashboard resource: **Settings → Dashboards → ⋮ → Resources → Add**, URL `/local/split-flap-board-card.js`, type **JavaScript module**.

## Setup

Create two text helpers (**Settings → Devices & services → Helpers → Create helper → Text**), each with a maximum length of 255:

- `input_text.board_message`: messages you type
- `input_text.board_event`: alerts from automations (optional)

The card works best in a **Panel** view, or anywhere wide.

### Minimal example

```yaml
type: custom:split-flap-board-card
message_entity: input_text.board_message
pages:
  - type: clock
    weather_entity: weather.home
  - type: art
```

### Full example

```yaml
type: custom:split-flap-board-card
message_entity: input_text.board_message
message_hours: 4
event_entity: input_text.board_event
event_minutes: 30
rotate_seconds: 45
input: all            # all | admin | none: who sees the message box
sound: true
pages:
  - type: clock
    weather_entity: weather.home
  - type: text
    text: "NEXT TRAIN||{sensor.next_train.departure_time} {sensor.next_train}|TO {sensor.next_train.destination}"
  - type: flightradar24
    entity: sensor.flightradar24_current_in_area
  - type: art
    designs: [sunset, night_sky, rainbow, my_heart]
    custom:
      my_heart:
        - "......................"
        - "........RR..RR........"
        - ".......RRRRRRRR......."
        - "........RRRRRR........"
        - ".........RRRR........."
        - "..........RR.........."
```

## Options

| Option | Default | Description |
|---|---|---|
| `message_entity` | none | `input_text` for typed messages. Without it, no message box is shown. |
| `message_hours` | `4` | How long a typed message stays up. |
| `event_entity` | none | `input_text` that automations write alerts to. |
| `event_minutes` | `30` | How long an alert stays up. |
| `rotate_seconds` | `45` | Time on each page. |
| `input` | `all` | Who gets the message box: `all`, `admin` or `none`. |
| `sound` | `true` | Allow the clack sound. Browsers only play it after the first tap on the board. Each device can mute it. |
| `rows` / `cols` | `6` / `22` | Board size. Built-in art is drawn for 6 × 22. |
| `pages` | clock | List of pages, shown in turn. |
| `puzzle` | none | See Puzzle mode. |

### Writing on the board

- Use `|` for a new line. Words wrap automatically.
- Colour tiles: `{R}` red, `{O}` orange, `{Y}` yellow, `{G}` green, `{B}` blue, `{V}` violet, `{W}` white, `{K}` black.
- Supported characters: `A–Z 0–9 ! @ # $ ( ) - + & = ; : ' " % , . / ? °`. Anything else, such as emoji, is skipped.

### Page types

| Type | Options | Shows |
|---|---|---|
| `clock` | `weather_entity`, `locale` | Day, date, time and current weather. |
| `text` | `text`, `hide_if_unavailable` (default `true`) | Your own text. `{sensor.x}` is replaced with the state and `{sensor.x.attribute}` with an attribute. The page is skipped if an entity is unavailable. |
| `flightradar24` | `entity`, `title`, `distance_unit` | Nearest airborne flight: number, airline, route, aircraft, altitude and distance. Needs the [Flightradar24 integration](https://github.com/AlexandrErohin/home-assistant-flightradar24). |
| `art` | `designs`, `custom`, `seasonal` | One pixel-art design each time round. Christmas designs appear in December only, unless listed in `designs` with `seasonal: false`. |

Built-in designs: `christmas_tree`, `snowman`, `presents`, `sunset`, `plane`, `chequered_flag`, `night_sky`, `rainbow`, `confetti`.

Custom designs are 6 strings of 22 characters, using the colour letters above and `.` for an empty tile.

### Sending alerts from automations

```yaml
action: input_text.set_value
target:
  entity_id: input_text.board_event
data:
  value: "FROST TONIGHT | {B}{B} COVER THE CAR {B}{B}"
```

### Puzzle mode

Create a **Number** helper, e.g. `input_number.puzzle_stage` (min 0, max 10, step 1, box mode). Then:

```yaml
puzzle:
  stage_entity: input_number.puzzle_stage
  hint_minutes: 5
  finale: "{G}{G}{G} ALL CODES CRACKED {G}{G}{G}|WELL DONE"
  codes:
    - text: "CODE 1 OF 2|MORSE||... / .- / -. / - / .-"
      hint: "DOTS AND DASHES"
      answer: santa
    - text: "CODE 2 OF 2|JULIUS SAYS THREE||PLQFH SLHV"
      hint: "MOVE EACH LETTER BACK THREE"
      answer: mince pies
```

Admins get a **🕵️ Puzzle** button to start and stop the game. While it runs, everyone sees an answer box. Answers ignore case and spaces. Your answers sit in the dashboard config, so anyone who can edit the dashboard can read them.

## Privacy and security

- No external network requests, analytics or tracking.
- It only reads entity states Home Assistant already sends to your browser.
- The only things it changes are the `input_text` and `input_number` helpers you configure.
- All text goes on the board as plain text, never as HTML.

## Licence

MIT. See [LICENSE](LICENSE).
