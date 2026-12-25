import { streamDeck } from '@elgato/streamdeck';
import { InactivityMonitor } from 'deck-kit/async/inactivity_monitor';
import { scheduleTimeout } from 'deck-kit/async/schedule_timeout';
import { LanguageStore } from 'deck-kit/i18n/language_store';
import { readSystemLocale } from 'deck-kit/i18n/read_system_locale';
import { IdleTiming } from 'deck-kit/strip/idle_timing';

import { LikeAction } from './actions/like_action';
import { LikeTargetStore } from './actions/like_target_store';
import { NextTrackAction } from './actions/next_track_action';
import { NowPlayingScreen } from './actions/now_playing_screen';
import { OpenSearchAction } from './actions/open_search_action';
import { PlayOnDeviceAction } from './actions/play_on_device_action';
import { PlayPauseAction } from './actions/play_pause_action';
import { PlayerStateHub } from './actions/player_state_hub';
import { PlaylistsDialAction } from './actions/playlists_dial_action';
import { PreviousTrackAction } from './actions/previous_track_action';
import { ShowSpotifyAction } from './actions/show_spotify_action';
import { ToggleFullscreenAction } from './actions/toggle_fullscreen_action';
import { ToggleLyricsAction } from './actions/toggle_lyrics_action';
import { ToggleVideoAction } from './actions/toggle_video_action';
import { UiStateHub } from './actions/ui_state_hub';
import { VolumeDialAction } from './actions/volume_dial_action';
import { CurrentSpotifyHost } from './platform/current_spotify_host';
import { loadSpotifyHost } from './platform/load_spotify_host';
import { streamDeckGlobalSettings } from './settings/stream_deck_global_settings';
import { fetchCoverDataUrl } from './spotify/fetch_cover_data_url';
import { fetchTrackLyrics } from './spotify/fetch_track_lyrics';
import { setRunningSpotifyVolume } from './spotify/set_running_spotify_volume';
import { prepareSpotifyOnStartup } from './startup/prepare_spotify_on_startup';

const spotifyHost = await loadSpotifyHost();
CurrentSpotifyHost.provide(spotifyHost);

const playerStateHub = new PlayerStateHub();
const likeTargetStore = new LikeTargetStore(streamDeckGlobalSettings);
const languageStore = new LanguageStore({
	settings: streamDeckGlobalSettings,
	readSystemLocale: () =>
		readSystemLocale({
			environment: process.env,
			readIntlLocale: () => Intl.DateTimeFormat().resolvedOptions().locale,
		}),
	onError: (error) =>
		streamDeck.logger.warn('Cannot draw again after a language change', error),
});
const uiStateHub = new UiStateHub();
const inactivity = new InactivityMonitor({
	delayMilliseconds: IdleTiming.inactivityDelayMilliseconds,
	schedule: scheduleTimeout,
});
const nowPlaying = new NowPlayingScreen({
	inactivity,
	playerStateHub,
	fetchCover: async (url) =>
		spotifyHost.prepareCover(await fetchCoverDataUrl(url)),
	encodeFrame: spotifyHost.encodeFrame,
	fetchLyrics: fetchTrackLyrics,
	schedule: scheduleTimeout,
	now: Date.now,
	onError: (error) =>
		streamDeck.logger.debug('Cannot draw the now playing screen', error),
});

streamDeck.actions.registerAction(new OpenSearchAction(uiStateHub));
streamDeck.actions.registerAction(new ShowSpotifyAction(uiStateHub));
streamDeck.actions.registerAction(
	new ToggleLyricsAction(uiStateHub, languageStore)
);
streamDeck.actions.registerAction(
	new ToggleFullscreenAction(uiStateHub, languageStore)
);
streamDeck.actions.registerAction(new ToggleVideoAction(playerStateHub));
streamDeck.actions.registerAction(new PlayPauseAction(playerStateHub));
streamDeck.actions.registerAction(
	new PlayOnDeviceAction(playerStateHub, languageStore)
);
streamDeck.actions.registerAction(new PreviousTrackAction());
streamDeck.actions.registerAction(new NextTrackAction());
streamDeck.actions.registerAction(
	new PlaylistsDialAction(
		playerStateHub,
		likeTargetStore,
		nowPlaying,
		spotifyHost,
		languageStore
	)
);
streamDeck.actions.registerAction(
	new VolumeDialAction(
		spotifyHost,
		{
			read: () => playerStateHub.current?.appVolume,
			set: setRunningSpotifyVolume,
		},
		nowPlaying,
		languageStore
	)
);
streamDeck.actions.registerAction(
	new LikeAction(playerStateHub, likeTargetStore, languageStore)
);

void streamDeck.connect();
void likeTargetStore
	.load()
	.catch((error: unknown) =>
		streamDeck.logger.error('Cannot load the like target', error)
	);
void languageStore
	.load()
	.catch((error: unknown) =>
		streamDeck.logger.error('Cannot load the language', error)
	);
void prepareSpotifyOnStartup(spotifyHost);
