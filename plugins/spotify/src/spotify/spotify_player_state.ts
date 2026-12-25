import type { SpotifyPlayingMedia } from './spotify_playing_media';
import type { SpotifyPlayingTrack } from './spotify_playing_track';

/** What the plugin knows about Spotify playback: whether it is paused, which track is loaded and which Spotify Connect device plays, if any, and the level of its volume slider on this computer (0 to 1), when known. `playingMedia` is left undefined when the track cannot be switched between audio and video. */
export type SpotifyPlayerState = Readonly<{
	isPaused: boolean;
	trackUri: string | undefined;
	track: SpotifyPlayingTrack | undefined;
	activeDeviceId: string | undefined;
	appVolume: number | undefined;
	playingMedia:
		| (typeof SpotifyPlayingMedia)[keyof typeof SpotifyPlayingMedia]
		| undefined;
}>;
