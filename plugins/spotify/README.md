# Spotify Deck

Control the Spotify desktop app from Stream Deck: playback, likes, playlists, lyrics, full screen, and the volume of Spotify or of any other app.

Install and develop it as described in the [root README](../../README.md).

## Actions

- **Play / Pause**, **Previous track**, **Next track**: control playback.
- **Play on device**: moves playback to a Spotify Connect device: this PC, your phone, a TV or a speaker.
- **Like**: adds the current track to the playlist picked on the Playlists dial (Liked Songs by default).
- **Playlists** (dial): browse your playlists, play one, or add the playing track to one.
- **Volume** (dial): controls the volume of Spotify, of the app in the foreground, or of an app you pick.
- **Toggle lyrics**: shows or hides the lyrics view.
- **Toggle full screen**: enters or exits the Spotify full screen mode.
- **Toggle video**: switches the current track between audio and its music video; greyed when the track has none.
- **Open search**: brings Spotify to the front with the search field focused.
- **Show Spotify**: brings the Spotify window to the foreground.

## Language

The plugin exists in English and French: the keys, the touch strips and the property inspectors. Every property inspector has a **Language / Langue** select with three choices: follow the system (the default), French, or English. The choice is kept in the global settings of the plugin, next to the playlist of the Like key, and redraws every key and strip at once. Following the system reads the locale from the environment of the plugin (`LC_ALL`, then `LC_MESSAGES`, then `LANG`), then from the runtime when none is set; any locale that is not French gives English. Track, artist, playlist, device and app names, the lyrics and the covers come from Spotify and the system, and are not translated; only Liked Songs is named "Titres likés" in French. The names and tooltips of the actions in the Stream Deck app follow the language of that app (`fr.json` next to the manifest); OpenDeck shows them in English.

## How the plugin reaches Spotify

Spotify has no local API for its desktop app, so the plugin drives the app through its Chrome DevTools port, `9229` on `localhost`. Spotify opens that port only when it is launched with `--remote-debugging-port`:

- When Spotify is not running, the plugin starts it with the flag.
- When Spotify is already running without the port, the plugin closes it and starts it again with the flag. Playback stops for a moment when the plugin starts.

The desktop app itself fetches the lyrics, with its own session: the plugin needs no Spotify account setup or API key.

## Linux

The plugin runs on Linux under [OpenDeck](https://github.com/ninjadev64/OpenDeck), with the same actions and settings as on Windows. It is built for KDE Plasma on Wayland with PipeWire and the `spotify` command on the `PATH` (for example the AUR package).

- **Debug port**: add `--remote-debugging-port=9229` to `~/.config/spotify-flags.conf`, one flag per line, so Spotify always opens the port. Without it the plugin closes Spotify and starts it again with the flag.
- **Volume of apps**: needs `pactl` (PipeWire or PulseAudio). It lists the apps playing sound and changes their volume. An app picked on Windows as `firefox.exe` matches `firefox` on Linux.
- **Volume of Spotify**: when the dial targets Spotify (directly, as the focused app or as a picked app), it shows and moves the volume slider of Spotify itself. Spotify plays music videos through a second audio stream that would lower the sound twice, so the dial puts that stream back to 100 % after moving the slider. Muting still mutes the streams. While the slider is out of reach (no debug port, or playback on another device), the dial changes the volume of the streams like for any other app.
- **Raising the Spotify window** (Show Spotify, and the "bring to front" option of other keys) and the **focused app** volume target need [kdotool](https://github.com/jinliu/kdotool), an optional install (`kdotool` in the AUR). Without it those keys show an alert and the focused app target reads "No app"; the plugin logs one hint. Every other action works without kdotool.
- **Covers and text**: OpenDeck draws SVG without the pictures embedded in it, so on Linux the plugin turns each touch strip frame into a PNG itself (with the `resvg` library shipped in the plugin). Text uses the font `fc-match Arial` returns (fontconfig); titles with CJK or emoji use all system fonts, which draws a little slower.
- A KDE session variable `KDE_SESSION_VERSION=6` must reach the plugin: start OpenDeck from your desktop session.

## Troubleshooting

### `Spotify did not open its DevTools port 9229`

Spotify is running without the debug port, often because the system started it at logon. Close Spotify completely, or turn off its autostart, then press any Spotify Deck key: the plugin starts Spotify with the port. On Linux, add the flag to `~/.config/spotify-flags.conf` instead.
