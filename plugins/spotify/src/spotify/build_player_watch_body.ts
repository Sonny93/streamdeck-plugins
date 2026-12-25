import { SpotifyMediaSignals } from './spotify_media_signals';
import { SpotifyPlayerBinding } from './spotify_player_binding';
import { SpotifyPlayingMedia } from './spotify_playing_media';
import { SpotifyServices } from './spotify_services';

const PREFERRED_IMAGE_LABELS = ['small', 'standard'];

/**
 * Builds the body, for `buildPlatformExpression`, of the idempotent script that reports the player state through the CDP binding.
 * It reports the current state immediately, then re-reads it on every player `update` event and reports only changes.
 * The state carries the loaded track's title, artists, cover reference (label small, then standard, then the first image) and playback position,
 * plus the Spotify Connect device playing it, re-read on every Connect `update` event too (left out when Spotify has no Connect service).
 * It also carries the level of Spotify's own volume slider, re-read on every `volume` event, and left `null` while it is unknown:
 * no playback service, a level of -1, or a slider that belongs to another Spotify Connect device.
 * Last, it says whether the audio or the video of the track plays, read from the player signals, and `null` when it cannot be switched.
 * Injecting it again replaces the previous listener, even one left by an older version of the script, and re-sends the current state.
 */
export function buildPlayerWatchBody(): string {
	return `
		const bindingName = ${JSON.stringify(SpotifyPlayerBinding.name)};
		const watcherProperty = ${JSON.stringify(SpotifyPlayerBinding.guardProperty)};
		const preferredImageLabels = ${JSON.stringify(PREFERRED_IMAGE_LABELS)};
		const player = resolve(${JSON.stringify(SpotifyServices.player)});
		const connect = (() => {
			try { return resolve(${JSON.stringify(SpotifyServices.connect)}); } catch { return undefined; }
		})();
		const playback = (() => {
			try {
				const service = resolve(${JSON.stringify(SpotifyServices.playback)});
				return typeof service?.getVolume === 'function' && typeof service.getEvents === 'function' ? service : undefined;
			} catch { return undefined; }
		})();
		const state = window[watcherProperty] ?? (window[watcherProperty] = { lastPayload: undefined, unsubscribe: undefined, unsubscribeConnect: undefined, unsubscribeVolume: undefined });
		let volumeLevel;
		let isVolumeLocal;
		const readAppVolume = () => {
			const isRemote = isVolumeLocal === false || connect?.getState()?.activeDevice?.isLocal === false;
			const isKnown = typeof volumeLevel === 'number' && volumeLevel >= 0 && volumeLevel <= 1;
			return isKnown && !isRemote ? volumeLevel : null;
		};
		const fetchVolume = async () => {
			try { return await playback?.getVolume(); } catch { return undefined; }
		};
		const pickImageUrl = (item) => {
			const images = item.images ?? item.album?.images ?? [];
			const image = preferredImageLabels.map((label) => images.find((candidate) => candidate.label === label)).find((candidate) => candidate !== undefined) ?? images[0];
			return image?.url ?? null;
		};
		const describeTrack = (playerState) => {
			const item = playerState.item;
			if (!item) { return null; }
			return {
				title: item.name ?? '',
				artistNames: (item.artists ?? []).map((artist) => artist.name).filter((name) => typeof name === 'string'),
				imageUrl: pickImageUrl(item),
				durationMilliseconds: playerState.duration ?? item.duration?.milliseconds ?? 0,
				positionMilliseconds: playerState.positionAsOfTimestamp ?? 0,
				positionTimestamp: playerState.timestamp ?? Date.now(),
				playbackSpeed: playerState.speed ?? 1,
			};
		};
		const describePlayingMedia = (playerState) => {
			const signals = playerState.signals ?? [];
			if (signals.includes(${JSON.stringify(SpotifyMediaSignals.switchToAudio)})) { return ${JSON.stringify(SpotifyPlayingMedia.video)}; }
			if (signals.includes(${JSON.stringify(SpotifyMediaSignals.switchToVideo)})) { return ${JSON.stringify(SpotifyPlayingMedia.audio)}; }
			return null;
		};
		const report = async (force) => {
			const playerState = await player.getState();
			const payload = JSON.stringify({
				isPaused: playerState.isPaused,
				trackUri: playerState.item?.uri ?? null,
				track: describeTrack(playerState),
				activeDeviceId: connect?.getState()?.activeDevice?.id ?? null,
				appVolume: readAppVolume(),
				playingMedia: describePlayingMedia(playerState),
			});
			const binding = window[bindingName];
			if (typeof binding !== 'function') { return; }
			if (!force && payload === state.lastPayload) { return; }
			state.lastPayload = payload;
			binding(payload);
		};
		if (typeof state.unsubscribe === 'function') { state.unsubscribe(); }
		state.unsubscribe = player.getEvents().addListener('update', () => { void report(false); });
		if (typeof state.unsubscribeConnect === 'function') { state.unsubscribeConnect(); }
		state.unsubscribeConnect = connect?.getEvents().addListener('update', () => { void report(false); });
		if (typeof state.unsubscribeVolume === 'function') { state.unsubscribeVolume(); }
		state.unsubscribeVolume = playback?.getEvents().addListener('volume', ({ data }) => {
			volumeLevel = data.volume;
			isVolumeLocal = data.isLocal;
			void report(false);
		});
		const initialVolume = await fetchVolume();
		volumeLevel ??= initialVolume;
		await report(true);
	`;
}
